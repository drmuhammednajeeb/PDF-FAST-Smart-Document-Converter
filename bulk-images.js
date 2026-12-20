(() => {
 const $=id=>document.getElementById(id), input=$("bulkInput"),zone=$("bulkDropzone"),list=$("bulkList"),convert=$("bulkConvert"),excel=$("bulkExportExcel"),word=$("bulkExportWord"),status=$("bulkStatus"),progress=$("bulkProgress"),refresh=$("bulkRefresh");
 const API="https://pdf-fast-converter-api.onrender.com",MAX_FILES=100,MAX_BYTES=50*1024*1024,RATES=[48,43,38,30,5];let images=[],busy=false;
 const bytes=n=>n<1048576?(n/1024).toFixed(1)+" KB":(n/1048576).toFixed(2)+" MB";
 const safe=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const discounted=x=>{const p=Number(x.original),r=Number(x.discountRate);return x.original!==""&&Number.isFinite(p)&&p>=0&&RATES.includes(r)?(p*(1-r/100)).toFixed(2):"—";};
 function discountLabel(x){return x.original!==""&&Number.isFinite(Number(x.original))&&Number(x.original)>=0?"بعد الخصم: "+discounted(x)+" ريال":"أدخل السعر الأساسي";}
 function validate(showMessage=true){const total=images.reduce((s,x)=>s+x.file.size,0);let ok=images.length>0&&images.length<=MAX_FILES&&total<=MAX_BYTES;
  images.forEach(x=>{const a=Number(x.original);if(!x.productNameAr.trim()||!x.productNameEn.trim()||x.productNameAr.length>120||x.productNameEn.length>120||x.original===""||!Number.isFinite(a)||a<0||!RATES.includes(Number(x.discountRate)))ok=false;});
  convert.disabled=!ok||busy;excel.disabled=!ok||busy;word.disabled=!ok||busy;
  if(showMessage&&images.length>MAX_FILES)status.textContent="الحد الأقصى 100 صورة.";
  else if(showMessage&&total>MAX_BYTES)status.textContent="إجمالي حجم الصور يتجاوز 50 MB.";
  else if(showMessage&&images.length&&!ok)status.textContent="أدخل اسم المنتج بالعربية والإنجليزية والسعر الأساسي واختر نسبة الخصم لكل صورة.";
  else if(showMessage)status.textContent=images.length?"البيانات مكتملة. راجع الأسعار ونسب الخصم ثم أنشئ ملف PDF واحداً.":"أضف الصور للبدء، ثم أدخل اسم المنتج والسعر الرسمي واختر نسبة الخصم.";
  return ok;
 }
 function render(){list.innerHTML="";$("bulkToolbar").hidden=!images.length;$("bulkCount").textContent=images.length+" صورة · "+bytes(images.reduce((s,x)=>s+x.file.size,0));
  images.forEach((item,i)=>{const card=document.createElement("article");card.className="bulk-item";
   const options=RATES.map(rate=>'<option value="'+rate+'" '+(Number(item.discountRate)===rate?"selected":"")+'>'+rate+'%</option>').join("");
   card.innerHTML='<img class="bulk-thumb" src="'+item.url+'" alt="معاينة '+(i+1)+'"><div class="bulk-name">'+(i+1)+'. '+safe(item.file.name)+'<label class="bulk-field">اسم المنتج بالعربي<input type="text" maxlength="120" data-product-ar value="'+safe(item.productNameAr)+'" placeholder="اسم المنتج بالعربي"></label><label class="bulk-field">اسم المنتج بالإنجليزي<input type="text" maxlength="120" data-product-en value="'+safe(item.productNameEn)+'" placeholder="Product name in English"></label></div><label class="bulk-field">السعر الأساسي (ريال)<input type="number" min="0" step="0.01" inputmode="decimal" data-price="original" value="'+safe(item.original)+'" placeholder="اكتب السعر الأساسي"></label><label class="bulk-field">نسبة الخصم<select data-discount-rate>'+options+'</select><span class="bulk-discount" data-discount>'+discountLabel(item)+'</span></label><div class="bulk-controls"><button type="button" data-move="up" aria-label="تقديم" '+(i===0?"disabled":"")+' >↑</button><button type="button" data-move="down" aria-label="تأخير" '+(i===images.length-1?"disabled":"")+' >↓</button><button type="button" data-remove aria-label="حذف الصورة">×</button></div>';
   card.querySelectorAll("input").forEach(el=>el.addEventListener("input",()=>{if(el.dataset.price)item[el.dataset.price]=el.value;if(el.dataset.productAr!==undefined)item.productNameAr=el.value;if(el.dataset.productEn!==undefined)item.productNameEn=el.value;card.querySelector("[data-discount]").textContent=discountLabel(item);validate();}));
   card.querySelector("[data-discount-rate]").addEventListener("change",e=>{item.discountRate=Number(e.target.value);card.querySelector("[data-discount]").textContent=discountLabel(item);validate();});
   card.querySelectorAll("[data-move]").forEach(btn=>btn.addEventListener("click",()=>{const j=btn.dataset.move==="up"?i-1:i+1;[images[i],images[j]]=[images[j],images[i]];render();}));
   card.querySelector("[data-remove]").addEventListener("click",()=>{URL.revokeObjectURL(item.url);images.splice(i,1);render();});list.appendChild(card);
  });validate();
 }
 function addFiles(fileList){if(busy)return;const incoming=[...fileList];if(!incoming.length)return;const allowed=["jpg","jpeg","png","webp","bmp","tif","tiff"],valid=incoming.filter(f=>allowed.includes((f.name.split(".").pop()||"").toLowerCase()));
  if(valid.length!==incoming.length)status.textContent="تم تجاهل الملفات التي ليست صوراً مدعومة.";if(images.length+valid.length>MAX_FILES){status.textContent="يمكن إضافة حتى 100 صورة فقط.";return;}
  valid.forEach(file=>images.push({file,url:URL.createObjectURL(file),productNameAr:"",productNameEn:"",original:"",discountRate:48}));render();
 }
 input.addEventListener("change",e=>{addFiles(e.target.files);input.value="";});["dragenter","dragover"].forEach(ev=>zone.addEventListener(ev,e=>{e.preventDefault();zone.classList.add("drag");}));["dragleave","drop"].forEach(ev=>zone.addEventListener(ev,e=>{e.preventDefault();zone.classList.remove("drag");}));zone.addEventListener("drop",e=>addFiles(e.dataTransfer.files));
 $("bulkClear").addEventListener("click",()=>{if(busy)return;images.forEach(x=>URL.revokeObjectURL(x.url));images=[];render();});
 refresh.addEventListener("click",()=>{if(busy)return;[...list.querySelectorAll(".bulk-item")].forEach((card,i)=>{const item=images[i];if(!item)return;const nameAr=card.querySelector("[data-product-ar]"),nameEn=card.querySelector("[data-product-en]"),original=card.querySelector("[data-price=original]"),rate=card.querySelector("[data-discount-rate]");if(nameAr)item.productNameAr=nameAr.value;if(nameEn)item.productNameEn=nameEn.value;if(original)item.original=original.value;if(rate)item.discountRate=Number(rate.value);});render();status.textContent="تم تحديث البيانات دون حذف الصور أو الأسعار. يمكنك متابعة الحفظ.";});
 convert.addEventListener("click",async()=>{if(busy||!validate())return;
  const selected=images.slice(),pricing=selected.map(x=>({productNameAr:x.productNameAr.trim(),productNameEn:x.productNameEn.trim(),original:Number(x.original),discountRate:Number(x.discountRate)})),form=new FormData();
  selected.forEach(x=>form.append("files",x.file,x.file.name));form.append("pricing",JSON.stringify(pricing));
  const name=($("bulkOutputName").value.trim()||"PDF-FAST-Products").replace(/\.pdf$/i,"").replace(/[\\/:*?"<>|]/g,"-").trim()||"PDF-FAST-Products";
  busy=true;convert.disabled=true;refresh.disabled=true;$("bulkClear").disabled=true;input.disabled=true;list.style.pointerEvents="none";list.style.opacity=".65";progress.hidden=false;status.textContent="جارٍ إنشاء ملف PDF واحد والتحقق من الأسعار والخصومات...";
  try{const response=await fetch(API+"/api/convert-images",{method:"POST",body:form});if(!response.ok){let msg="تعذر إنشاء ملف PDF.";try{const d=await response.json();msg=d.detail||msg;}catch(_){}throw new Error(msg);}
   const buffer=await response.arrayBuffer();if(buffer.byteLength<8)throw new Error("الملف المستلم فارغ أو غير مكتمل.");if(new TextDecoder().decode(new Uint8Array(buffer,0,5))!=="%PDF-")throw new Error("الخادم لم يُرجع ملف PDF صالحاً.");
   const blob=new Blob([buffer],{type:"application/pdf"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name+".pdf";a.style.display="none";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);status.textContent="تم إنشاء ملف PDF والتحقق من صيغته. بدأ تنزيل الملف الموحد على جهازك.";
  }catch(err){status.textContent=(err.message||"تعذر الاتصال بمحرك التحويل.")+" يمكنك إعادة المحاولة؛ الصور والبيانات ما زالت محفوظة.";}
  finally{busy=false;progress.hidden=true;refresh.disabled=false;$("bulkClear").disabled=false;input.disabled=false;list.style.pointerEvents="";list.style.opacity="";validate(false);}
 });

 function exportName(ext){return (($(\"bulkOutputName\").value.trim()||\"PDF-FAST-Products\").replace(/\.(pdf|xlsx|docx)$/i,\"\").replace(/[\\/:*?\"<>|]/g,\"-\").trim()||\"PDF-FAST-Products\")+ext;}
 function currentItems(){return images.map(x=>({file:x.file,productNameAr:x.productNameAr.trim(),productNameEn:x.productNameEn.trim(),original:Number(x.original),discountRate:Number(x.discountRate),final:Number(discounted(x))}));}
 function downloadBlob(blob,name){const url=URL.createObjectURL(blob),a=document.createElement(\"a\");a.href=url;a.download=name;a.style.display=\"none\";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
 excel.addEventListener(\"click\",()=>{
  if(!validate()||!window.XLSX)return;
  try{
   const rows=[[\"اسم المنتج بالعربي\",\"Product name (English)\",\"السعر الأساسي (ريال)\",\"السعر بعد الخصم (ريال)\",\"نسبة الخصم (حساب داخلي)\"]];
   const items=currentItems();
   items.forEach((x,i)=>{const n=i+2;rows.push([x.productNameAr,x.productNameEn,x.original,{f:\"ROUND(C\"+n+\"*(1-E\"+n+\"/100),2)\",t:\"n\",z:\"#,##0.00\"},x.discountRate]);});
   const ws=XLSX.utils.aoa_to_sheet(rows);
   ws[\"!cols\"]=[{wch:28},{wch:32},{wch:22},{wch:25},{hidden:true,wch:18}];
   ws[\"!autofilter\"]={ref:\"A1:D\"+(items.length+1)};
   ws[\"!freeze\"]={xSplit:0,ySplit:1};
   const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,\"قائمة المنتجات\");
   XLSX.writeFile(wb,exportName(\".xlsx\"));
   status.textContent=\"تم تجهيز ملف Excel قابل للتعديل، مع معادلة لحساب السعر النهائي تلقائياً. عمود نسبة الحساب مخفي.\";
  }catch(err){status.textContent=\"تعذر إنشاء Excel: \"+(err.message||\"خطأ غير معروف\");}
 });
 async function imagePng(file){
  const bitmap=await createImageBitmap(file);
  const scale=Math.min(1,1200/bitmap.width,900/bitmap.height),canvas=document.createElement(\"canvas\");
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const ctx=canvas.getContext(\"2d\");ctx.fillStyle=\"#ffffff\";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close?.();
  const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error(\"تعذر تجهيز صورة المنتج\")),\"image/png\"));
  return {data:new Uint8Array(await blob.arrayBuffer()),width:canvas.width,height:canvas.height};
 }
 word.addEventListener(\"click\",async()=>{
  if(!validate()||!window.docx)return;
  busy=true;validate(false);refresh.disabled=true;$(\"bulkClear\").disabled=true;input.disabled=true;progress.hidden=false;status.textContent=\"جارٍ تجهيز مستند Word والصور...\";
  try{
   const D=window.docx,items=currentItems(),children=[];
   children.push(new D.Paragraph({text:\"كتالوج المنتجات والأسعار\",heading:D.HeadingLevel.TITLE,bidi:true,alignment:D.AlignmentType.CENTER,spacing:{after:300}}));
   children.push(new D.Paragraph({text:\"PDF FAST | Editable Product Catalog\",alignment:D.AlignmentType.CENTER,spacing:{after:400}}));
   for(let i=0;i<items.length;i++){
    const x=items[i];
    children.push(new D.Paragraph({text:x.productNameAr,bidi:true,heading:D.HeadingLevel.HEADING_1,alignment:D.AlignmentType.RIGHT,spacing:{before:260,after:80}}));
    children.push(new D.Paragraph({text:x.productNameEn,alignment:D.AlignmentType.LEFT,spacing:{after:120}}));
    try{
     const pic=await imagePng(x.file),factor=Math.min(1,420/pic.width,300/pic.height);
     children.push(new D.Paragraph({alignment:D.AlignmentType.CENTER,children:[new D.ImageRun({data:pic.data,transformation:{width:Math.round(pic.width*factor),height:Math.round(pic.height*factor)},type:\"png\"})],spacing:{after:160}}));
    }catch(_){children.push(new D.Paragraph({text:\"[صورة المنتج غير متاحة للتضمين]\",alignment:D.AlignmentType.CENTER}));}
    children.push(new D.Paragraph({text:\"السعر الأساسي: \"+x.original.toLocaleString(\"en-US\",{maximumFractionDigits:2})+\" ريال\",bidi:true,alignment:D.AlignmentType.RIGHT,spacing:{after:80}}));
    children.push(new D.Paragraph({text:\"بعد الخصم: \"+x.final.toLocaleString(\"en-US\",{maximumFractionDigits:2})+\" ريال\",bidi:true,alignment:D.AlignmentType.RIGHT,spacing:{after:260}}));
   }
   const doc=new D.Document({sections:[{properties:{page:{size:{orientation:D.PageOrientation.PORTRAIT}}},children:children}]});
   const blob=await D.Packer.toBlob(doc);downloadBlob(blob,exportName(\".docx\"));
   status.textContent=\"تم إنشاء مستند Word قابل للتعديل مع صور المنتجات وأسمائها وأسعارها.\";
  }catch(err){status.textContent=\"تعذر إنشاء Word: \"+(err.message||\"خطأ غير معروف\");}
  finally{busy=false;progress.hidden=true;refresh.disabled=false;$(\"bulkClear\").disabled=false;input.disabled=false;validate(false);}
 });
 render();
})();