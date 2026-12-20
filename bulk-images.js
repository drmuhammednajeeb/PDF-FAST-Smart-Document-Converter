(() => {
 const $=id=>document.getElementById(id), input=$("bulkInput"),zone=$("bulkDropzone"),list=$("bulkList"),convert=$("bulkConvert"),status=$("bulkStatus"),progress=$("bulkProgress"),refresh=$("bulkRefresh");
 const API="https://pdf-fast-converter-api.onrender.com",MAX_FILES=100,MAX_BYTES=50*1024*1024;let images=[],busy=false;
 const bytes=n=>n<1048576?(n/1024).toFixed(1)+" KB":(n/1048576).toFixed(2)+" MB";
 const safe=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 function discount(x){const a=Number(x.original),b=Number(x.discounted);return x.original!==""&&x.discounted!==""&&a>0&&b>=0&&b<=a?((a-b)/a*100).toFixed(1)+"% خصم":"أدخل السعرين";}
 function validate(showMessage=true){const total=images.reduce((s,x)=>s+x.file.size,0);let ok=images.length>0&&images.length<=MAX_FILES&&total<=MAX_BYTES;
 images.forEach(x=>{const a=Number(x.original),b=Number(x.discounted);if(!x.productName.trim()||x.productName.length>120||x.original===""||x.discounted===""||!Number.isFinite(a)||!Number.isFinite(b)||a<0||b<0||b>a)ok=false;});
 convert.disabled=!ok;if(showMessage&&images.length>MAX_FILES)status.textContent="الحد الأقصى 100 صورة.";else if(showMessage&&total>MAX_BYTES)status.textContent="إجمالي حجم الصور يتجاوز 50 MB.";else if(showMessage&&images.length&&!ok)status.textContent="أدخل اسم المنتج والسعر الأصلي وسعر الخصم لكل صورة، وتأكد أن سعر الخصم لا يتجاوز السعر الأصلي.";else if(showMessage)status.textContent=images.length?"كل شيء جاهز. راجع ترتيب الصور ثم أنشئ PDF.":"أضف الصور للبدء. أدخل السعر الأصلي وسعر العرض لكل صورة.";return ok;
 }
 function render(){list.innerHTML="";$("bulkToolbar").hidden=!images.length;$("bulkCount").textContent=images.length+" صورة · "+bytes(images.reduce((s,x)=>s+x.file.size,0));
 images.forEach((item,i)=>{const card=document.createElement("article");card.className="bulk-item";
 card.innerHTML='<img class="bulk-thumb" src="'+item.url+'" alt="معاينة '+(i+1)+'"><div class="bulk-name">'+(i+1)+'. '+safe(item.file.name)+'<label class="bulk-field">اسم المنتج<input type="text" maxlength="120" data-product-name value="'+safe(item.productName)+'" placeholder="اكتب اسم المنتج"></label></div><label class="bulk-field">السعر (ر.س)<input type="number" min="0" step="0.01" inputmode="decimal" data-price="original" value="'+safe(item.original)+'" placeholder="السعر الأصلي"></label><label class="bulk-field">السعر بعد الخصم (ر.س)<input type="number" min="0" step="0.01" inputmode="decimal" data-price="discounted" value="'+safe(item.discounted)+'" placeholder="سعر الخصم"><span class="bulk-discount" data-discount>'+discount(item)+'</span></label><div class="bulk-controls"><button type="button" data-move="up" aria-label="تقديم" '+(i===0?"disabled":"")+' >↑</button><button type="button" data-move="down" aria-label="تأخير" '+(i===images.length-1?"disabled":"")+' >↓</button><button type="button" data-remove aria-label="حذف الصورة">×</button></div>';
 card.querySelectorAll("input").forEach(el=>el.addEventListener("input",()=>{if(el.dataset.price)item[el.dataset.price]=el.value;if(el.dataset.productName!==undefined)item.productName=el.value;card.querySelector("[data-discount]").textContent=discount(item);validate();}));
 card.querySelectorAll("[data-move]").forEach(btn=>btn.addEventListener("click",()=>{const j=btn.dataset.move==="up"?i-1:i+1;[images[i],images[j]]=[images[j],images[i]];render();}));
 card.querySelector("[data-remove]").addEventListener("click",()=>{URL.revokeObjectURL(item.url);images.splice(i,1);render();});list.appendChild(card);});validate();}
 function addFiles(fileList){if(busy)return;const incoming=[...fileList];if(!incoming.length)return;const allowed=["jpg","jpeg","png","webp","bmp","tif","tiff"],valid=incoming.filter(f=>allowed.includes((f.name.split(".").pop()||"").toLowerCase()));
 if(valid.length!==incoming.length)status.textContent="تم تجاهل الملفات التي ليست صوراً مدعومة.";if(images.length+valid.length>MAX_FILES){status.textContent="يمكن إضافة حتى 100 صورة فقط.";return;}
 valid.forEach(file=>images.push({file,url:URL.createObjectURL(file),productName:"",original:"",discounted:""}));render();}
 input.addEventListener("change",e=>{addFiles(e.target.files);input.value="";});["dragenter","dragover"].forEach(ev=>zone.addEventListener(ev,e=>{e.preventDefault();zone.classList.add("drag");}));["dragleave","drop"].forEach(ev=>zone.addEventListener(ev,e=>{e.preventDefault();zone.classList.remove("drag");}));zone.addEventListener("drop",e=>addFiles(e.dataTransfer.files));
 $("bulkClear").addEventListener("click",()=>{if(busy)return;images.forEach(x=>URL.revokeObjectURL(x.url));images=[];render();});
 refresh.addEventListener("click",()=>{if(busy)return;[...list.querySelectorAll(".bulk-item")].forEach((card,i)=>{const item=images[i];if(!item)return;const name=card.querySelector("[data-product-name]");const original=card.querySelector("[data-price=original]");const discounted=card.querySelector("[data-price=discounted]");if(name)item.productName=name.value;if(original)item.original=original.value;if(discounted)item.discounted=discounted.value;});render();status.textContent="تم تحديث البيانات مع الاحتفاظ بجميع الصور وأسماء المنتجات والأسعار والترتيب. يمكنك الآن حفظها كملف PDF.";});
 convert.addEventListener("click",async()=>{
  if(busy||!validate())return;
  const selected=images.slice();
  const pricing=selected.map(x=>({productName:x.productName.trim(),original:Number(x.original),discounted:Number(x.discounted)}));
  const form=new FormData();
  selected.forEach(x=>form.append("files",x.file,x.file.name));
  form.append("pricing",JSON.stringify(pricing));
  const name=($("bulkOutputName").value.trim()||"PDF-FAST-Products").replace(/\.pdf$/i,"").replace(/[\\/:*?"<>|]/g,"-").trim()||"PDF-FAST-Products";
  busy=true;convert.disabled=true;refresh.disabled=true;$("bulkClear").disabled=true;input.disabled=true;
  list.style.pointerEvents="none";list.style.opacity=".65";
  progress.hidden=false;status.textContent="جارٍ إنشاء ملف PDF والتحقق منه...";
  try{
   const response=await fetch(API+"/api/convert-images",{method:"POST",body:form});
   if(!response.ok){let msg="تعذر إنشاء ملف PDF.";try{const d=await response.json();msg=d.detail||msg;}catch(_){}throw new Error(msg);}
   const buffer=await response.arrayBuffer();
   if(buffer.byteLength<8)throw new Error("الملف المستلم فارغ أو غير مكتمل. لم يبدأ التنزيل.");
   const signature=new TextDecoder().decode(new Uint8Array(buffer,0,5));
   if(signature!=="%PDF-")throw new Error("الخادم لم يُرجع ملف PDF صالحاً. لم يبدأ التنزيل.");
   const blob=new Blob([buffer],{type:"application/pdf"});
   const url=URL.createObjectURL(blob),a=document.createElement("a");
   a.href=url;a.download=name+".pdf";a.style.display="none";document.body.appendChild(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),60000);
   status.textContent="تم إنشاء ملف PDF والتحقق من صيغته. بدأ تنزيله على جهازك.";
  }catch(err){
   status.textContent=(err.message||"تعذر الاتصال بمحرك التحويل.")+" يمكنك إعادة المحاولة؛ ستبقى الصور والأسعار محفوظة في الصفحة.";
  }finally{
   busy=false;progress.hidden=true;refresh.disabled=false;$("bulkClear").disabled=false;input.disabled=false;
   list.style.pointerEvents="";list.style.opacity="";validate(false);
  }
 });
 render();
})();