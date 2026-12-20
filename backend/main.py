from __future__ import annotations
import asyncio, json, math, os, shutil, subprocess, tempfile, uuid
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from starlette.background import BackgroundTask
from PIL import Image, ImageOps
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
import arabic_reshaper
from bidi.algorithm import get_display
ROOT_DIR=Path(__file__).resolve().parent.parent
MAX_UPLOAD_BYTES=int(os.getenv("MAX_UPLOAD_BYTES",str(50*1024*1024)))
CONVERSION_TIMEOUT=int(os.getenv("CONVERSION_TIMEOUT","90"))
MAX_BULK_FILES=int(os.getenv("MAX_BULK_FILES","100"))
ALLOWED={".pdf",".doc",".docx",".docm",".odt",".rtf",".txt",".md",".html",".htm",".xls",".xlsx",".xlsm",".ods",".csv",".ppt",".pptx",".pptm",".odp",".svg",".odg",".fodt",".fods",".fodp",".png",".jpg",".jpeg",".webp",".tif",".tiff",".bmp"}
OFFICE=ALLOWED-{".pdf",".png",".jpg",".jpeg",".webp",".tif",".tiff",".bmp"}
IMAGES={".png",".jpg",".jpeg",".webp",".tif",".tiff",".bmp"}
slots=asyncio.Semaphore(2)
app=FastAPI(title="PDF FAST Conversion API",version="1.1.0")
app.add_middleware(CORSMiddleware,allow_origins=["*"],allow_methods=["GET","POST","OPTIONS"],allow_headers=["*"])
@app.get("/health")
async def health(): return {"status":"ok","service":"PDF FAST","maxUploadBytes":MAX_UPLOAD_BYTES,"maxBulkFiles":MAX_BULK_FILES}
@app.get("/")
async def root():
 index=ROOT_DIR/"index.html"
 return FileResponse(index) if index.exists() else {"service":"PDF FAST API","health":"/health"}
def image_to_pdf(source:Path,destination:Path):
 with Image.open(source) as img:
  img=ImageOps.exif_transpose(img)
  if getattr(img,"n_frames",1)>1:
   frames=[]
   for i in range(img.n_frames): img.seek(i);frames.append(img.convert("RGB").copy())
   frames[0].save(destination,"PDF",save_all=True,append_images=frames[1:],resolution=150)
  else: img.convert("RGB").save(destination,"PDF",resolution=150)
def arabic(text): return get_display(arabic_reshaper.reshape(text))
def create_catalog_pdf(paths,items,destination):
 font_path="/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
 if not Path(font_path).exists(): raise RuntimeError("Arabic font unavailable.")
 if "DejaVu" not in pdfmetrics.getRegisteredFontNames(): pdfmetrics.registerFont(TTFont("DejaVu",font_path))
 pw,ph=A4; margin=38; pdf=canvas.Canvas(str(destination),pagesize=A4,pageCompression=1)
 # Compact image viewport: substantially smaller on the page while retaining a crisp FHD-class source.
 box_w,box_h=240,300; box_x=(pw-box_w)/2; box_y=225
 for index,(path,item) in enumerate(zip(paths,items),1):
  pdf.setFillColorRGB(.97,.98,.99);pdf.roundRect(margin,ph-78,pw-2*margin,48,8,fill=1,stroke=0)
  pdf.setFillColorRGB(.12,.16,.22);pdf.setFont("DejaVu",9);pdf.drawRightString(pw-margin-12,ph-48,arabic(f"المنتج {index} من {len(items)}"))
  pdf.setFont("DejaVu",11);pdf.drawRightString(pw-margin-12,ph-62,arabic(item["productNameAr"].strip()))
  pdf.setFont("DejaVu",9);pdf.drawRightString(pw-margin-12,ph-77, item["productNameEn"].strip())
  # A restrained, consistent frame makes portrait and landscape photos visually balanced.
  pdf.setStrokeColorRGB(.86,.88,.91);pdf.setLineWidth(.8);pdf.roundRect(box_x,box_y,box_w,box_h,8,fill=0,stroke=1)
  with Image.open(path) as raw:
   # Normalize orientation first, then composite transparency onto white before RGB conversion.
   # This prevents transparent PNG/palette pixels from becoming black or showing hidden RGB data.
   raw.seek(0)
   oriented=ImageOps.exif_transpose(raw)
   if "A" in oriented.getbands() or "transparency" in oriented.info:
    rgba=oriented.convert("RGBA")
    white=Image.new("RGBA",rgba.size,(255,255,255,255))
    img=Image.alpha_composite(white,rgba).convert("RGB")
   else:
    img=oriented.convert("RGB")
   # Cap embedded raster dimensions at 1920 px on the long edge; never upscale.
   img.thumbnail((1920,1920),Image.Resampling.LANCZOS)
   iw,ih=img.size
   scale=min((box_w-24)/iw,(box_h-24)/ih,1.0)
   dw,dh=iw*scale,ih*scale
   x=box_x+(box_w-dw)/2; y=box_y+(box_h-dh)/2
   pdf.drawImage(ImageReader(img),x,y,width=dw,height=dh,preserveAspectRatio=True,mask="auto")
  original=Decimal(str(item["original"]));rate=Decimal(str(item["discountRate"]));discounted=(original*(Decimal("100")-rate)/Decimal("100")).quantize(Decimal("0.01"),rounding=ROUND_HALF_UP)
  money=lambda value: f"{value:,.0f}" if value==value.to_integral_value() else f"{value:,.2f}"
  pdf.setStrokeColorRGB(.78,.82,.87);pdf.line(margin,145,pw-margin,145)
  pdf.setFillColorRGB(.30,.33,.38);pdf.setFont("DejaVu",11)
  pdf.drawRightString(pw-margin,112,arabic(f"السعر الأساسي: {money(original)} ريال"))
  pdf.setFillColorRGB(.08,.38,.30);pdf.setFont("DejaVu",13)
  pdf.drawRightString(pw-margin,72,arabic(f"بعد الخصم: {money(discounted)} ريال"))
  pdf.setFillColorRGB(.42,.45,.49);pdf.setFont("DejaVu",8);pdf.drawCentredString(pw/2,28,f"PDF FAST | {index}/{len(items)}");pdf.showPage()
 pdf.save()
def office_to_pdf(source:Path,out_dir:Path):
 profile=f"file:///tmp/lo-profile-{uuid.uuid4().hex}"
 cmd=["soffice","--headless","--nologo","--nodefault","--nolockcheck","--norestore",f"-env:UserInstallation={profile}","--convert-to","pdf","--outdir",str(out_dir),str(source)]
 result=subprocess.run(cmd,capture_output=True,text=True,timeout=CONVERSION_TIMEOUT,check=False);output=out_dir/f"{source.stem}.pdf"
 if result.returncode or not output.exists() or output.stat().st_size==0: raise RuntimeError((result.stderr or result.stdout or "LibreOffice conversion failed.")[-1200:])
 return output
@app.post("/api/convert-images")
async def convert_images(files:list[UploadFile]=File(...),pricing:str=Form(...)):
 if not files or len(files)>MAX_BULK_FILES: raise HTTPException(413,f"يمكن رفع 1 إلى {MAX_BULK_FILES} صورة في الدفعة الواحدة.")
 try: items=json.loads(pricing)
 except Exception as exc: raise HTTPException(400,"بيانات الأسعار غير صالحة.") from exc
 if not isinstance(items,list) or len(items)!=len(files): raise HTTPException(400,"عدد بيانات الأسعار لا يطابق عدد الصور.")
 for item in items:
  if not isinstance(item,dict) or any(not isinstance(item.get(key),str) or not item[key].strip() or len(item[key].strip())>120 for key in ("productNameAr","productNameEn")): raise HTTPException(400,"أدخل اسم المنتج بالعربية والإنجليزية بحد أقصى 120 حرفاً لكل اسم.")
  try: original=float(item["original"]);rate=int(item["discountRate"])
  except (KeyError,TypeError,ValueError): raise HTTPException(400,"أدخل السعر الرسمي واختر نسبة الخصم لكل صورة.")
  if not math.isfinite(original) or original<0 or rate not in {48,43,38,30,5}: raise HTTPException(400,"السعر الأساسي غير صالح أو نسبة الخصم غير مدعومة.")
 work=Path(tempfile.mkdtemp(prefix="pdffast-bulk-"));paths=[];total=0
 try:
  for i,upload in enumerate(files):
   ext=Path(upload.filename or "image.jpg").suffix.lower()
   if ext not in IMAGES: raise HTTPException(415,f"الملف {i+1}: صيغة الصورة غير مدعومة.")
   target=work/f"image_{i+1:03d}{ext}";size=0
   with target.open("wb") as out:
    while chunk:=await upload.read(1024*1024):
     size+=len(chunk);total+=len(chunk)
     if total>MAX_UPLOAD_BYTES: raise HTTPException(413,"إجمالي حجم الصور يتجاوز الحد الأقصى 50 MB.")
     out.write(chunk)
   if size==0: raise HTTPException(400,f"الصورة {i+1} فارغة.")
   try:
    with Image.open(target) as check: check.verify()
   except Exception as exc: raise HTTPException(422,f"الصورة {i+1} تالفة أو غير قابلة للقراءة.") from exc
   paths.append(target)
  output=work/"PDF-FAST-Products.pdf"
  try: await asyncio.to_thread(create_catalog_pdf,paths,items,output)
  except Exception as exc: raise HTTPException(422,f"تعذر إنشاء كتالوج PDF: {exc}") from exc
  return FileResponse(output,media_type="application/pdf",filename="PDF-FAST-Products.pdf",background=BackgroundTask(shutil.rmtree,work,ignore_errors=True))
 except Exception: shutil.rmtree(work,ignore_errors=True);raise
@app.post("/api/convert")
async def convert(file:UploadFile=File(...)):
 name=Path(file.filename or "document").name;ext=Path(name).suffix.lower()
 if ext not in ALLOWED: raise HTTPException(415,"صيغة الملف غير مدعومة في محرك التحويل.")
 work=Path(tempfile.mkdtemp(prefix="pdffast-"))
 try:
  source=work/("input"+ext);size=0
  with source.open("wb") as out:
   while chunk:=await file.read(1024*1024):
    size+=len(chunk)
    if size>MAX_UPLOAD_BYTES: raise HTTPException(413,"حجم الملف يتجاوز الحد الأقصى 50 MB.")
    out.write(chunk)
  if size==0: raise HTTPException(400,"الملف فارغ.")
  if ext==".pdf": output=work/"converted.pdf";shutil.copyfile(source,output)
  elif ext in IMAGES:
   output=work/"converted.pdf"
   try: image_to_pdf(source,output)
   except Exception as exc: raise HTTPException(422,f"تعذر تحويل الصورة: {exc}") from exc
  elif ext in OFFICE:
   async with slots:
    try: output=await asyncio.to_thread(office_to_pdf,source,work)
    except subprocess.TimeoutExpired as exc: raise HTTPException(408,"انتهت مهلة التحويل؛ جرّب ملفاً أصغر.") from exc
    except RuntimeError as exc: raise HTTPException(422,f"تعذر تحويل المستند: {exc}") from exc
  else: raise HTTPException(415,"صيغة غير مدعومة.")
  return FileResponse(output,media_type="application/pdf",filename=Path(name).stem+".pdf",background=BackgroundTask(shutil.rmtree,work,ignore_errors=True))
 except Exception: shutil.rmtree(work,ignore_errors=True);raise
