from __future__ import annotations
import asyncio, os, shutil, subprocess, tempfile, uuid
from pathlib import Path
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from starlette.background import BackgroundTask
from PIL import Image, ImageOps

ROOT_DIR = Path(__file__).resolve().parent.parent
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_BYTES", str(50 * 1024 * 1024)))
CONVERSION_TIMEOUT = int(os.getenv("CONVERSION_TIMEOUT", "90"))
ALLOWED = {".pdf",".doc",".docx",".docm",".odt",".rtf",".txt",".md",".html",".htm",".xls",".xlsx",".xlsm",".ods",".csv",".ppt",".pptx",".pptm",".odp",".svg",".odg",".fodt",".fods",".fodp",".png",".jpg",".jpeg",".webp",".tif",".tiff",".bmp"}
OFFICE = ALLOWED - {".pdf",".png",".jpg",".jpeg",".webp",".tif",".tiff",".bmp"}
IMAGES = {".png",".jpg",".jpeg",".webp",".tif",".tiff",".bmp"}
slots = asyncio.Semaphore(2)
app = FastAPI(title="PDF FAST Conversion API", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET","POST","OPTIONS"], allow_headers=["*"])

@app.get("/health")
async def health():
    return {"status":"ok","service":"PDF FAST","maxUploadBytes":MAX_UPLOAD_BYTES}

@app.get("/")
async def root():
    index = ROOT_DIR / "index.html"
    return FileResponse(index) if index.exists() else {"service":"PDF FAST API","health":"/health"}

def image_to_pdf(source: Path, destination: Path):
    with Image.open(source) as img:
        img = ImageOps.exif_transpose(img)
        frames = []
        if getattr(img, "n_frames", 1) > 1:
            for i in range(img.n_frames):
                img.seek(i)
                frames.append(img.convert("RGB").copy())
            frames[0].save(destination, "PDF", save_all=True, append_images=frames[1:], resolution=150)
        else:
            img.convert("RGB").save(destination, "PDF", resolution=150)

def office_to_pdf(source: Path, out_dir: Path):
    profile = f"file:///tmp/lo-profile-{uuid.uuid4().hex}"
    cmd = ["soffice","--headless","--nologo","--nodefault","--nolockcheck","--norestore",
           f"-env:UserInstallation={profile}","--convert-to","pdf","--outdir",str(out_dir),str(source)]
    result = subprocess.run(cmd,capture_output=True,text=True,timeout=CONVERSION_TIMEOUT,check=False)
    output = out_dir / f"{source.stem}.pdf"
    if result.returncode or not output.exists() or output.stat().st_size == 0:
        raise RuntimeError((result.stderr or result.stdout or "LibreOffice conversion failed.")[-1200:])
    return output

@app.post("/api/convert")
async def convert(file: UploadFile = File(...)):
    name = Path(file.filename or "document").name
    ext = Path(name).suffix.lower()
    if ext not in ALLOWED:
        raise HTTPException(415, "صيغة الملف غير مدعومة في محرك التحويل.")
    work = Path(tempfile.mkdtemp(prefix="pdffast-"))
    try:
        source = work / ("input" + ext)
        size = 0
        with source.open("wb") as out:
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)
                if size > MAX_UPLOAD_BYTES:
                    raise HTTPException(413, "حجم الملف يتجاوز الحد الأقصى 50 MB.")
                out.write(chunk)
        if size == 0:
            raise HTTPException(400, "الملف فارغ.")
        if ext == ".pdf":
            output = work / "converted.pdf"
            shutil.copyfile(source, output)
        elif ext in IMAGES:
            output = work / "converted.pdf"
            try:
                image_to_pdf(source, output)
            except Exception as exc:
                raise HTTPException(422, f"تعذر تحويل الصورة: {exc}") from exc
        elif ext in OFFICE:
            async with slots:
                try:
                    output = await asyncio.to_thread(office_to_pdf, source, work)
                except subprocess.TimeoutExpired as exc:
                    raise HTTPException(408, "انتهت مهلة التحويل؛ جرّب ملفاً أصغر.") from exc
                except RuntimeError as exc:
                    raise HTTPException(422, f"تعذر تحويل المستند: {exc}") from exc
        else:
            raise HTTPException(415, "صيغة غير مدعومة.")
        return FileResponse(output,media_type="application/pdf",filename=Path(name).stem + ".pdf",background=BackgroundTask(shutil.rmtree, work, ignore_errors=True))
    except Exception:
        shutil.rmtree(work, ignore_errors=True)
        raise
