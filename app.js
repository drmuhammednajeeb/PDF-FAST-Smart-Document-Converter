(() => {
  const $ = (id) => document.getElementById(id);
  const input = $("fileInput"), zone = $("dropzone"), panel = $("filePanel");
  const convertBtn = $("convertBtn"), preview = $("preview"), previewWrap = $("previewWrap");
  const status = $("statusText"), progress = $("progress");
  let selectedFile = null, preparedHtml = "", objectUrl = "";

  $("year").textContent = new Date().getFullYear();
  const allowed = new Set(["pdf","doc","docx","docm","odt","rtf","txt","md","html","htm","xls","xlsx","xlsm","ods","csv","ppt","pptx","pptm","odp","svg","odg","fodt","fods","fodp","png","jpg","jpeg","webp","tif","tiff","bmp"]);
  const extOf = (name) => (name.split(".").pop() || "").toLowerCase();
  const formatBytes = (n) => n < 1024 ? n + " B" : n < 1048576 ? (n/1024).toFixed(1)+" KB" : (n/1048576).toFixed(2)+" MB";
  const escapeHtml = (s) => s.replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const setStatus = (message) => { status.textContent = message; };
  const safeHtml = (raw) => {
    const doc = new DOMParser().parseFromString(raw, "text/html");
    doc.querySelectorAll("script,iframe,object,embed,form,link,meta,base").forEach(el => el.remove());
    doc.body.querySelectorAll("*").forEach(el => {
      [...el.attributes].forEach(a => {
        if (/^on/i.test(a.name) || ((a.name === "href" || a.name === "src") && /^\s*javascript:/i.test(a.value))) el.removeAttribute(a.name);
      });
    });
    return doc.body.innerHTML;
  };
  const markdownToHtml = (text) => {
    const lines = text.split(/\r?\n/); let out = "", inList = false;
    for (const line of lines) {
      const t = line.trim();
      if (/^[-*]\s+/.test(t)) {
        if (!inList) { out += "<ul>"; inList = true; }
        out += "<li>"+escapeHtml(t.replace(/^[-*]\s+/,""))+"</li>"; continue;
      }
      if (inList) { out += "</ul>"; inList = false; }
      if (!t) { out += "<div style='height:8px'></div>"; continue; }
      const m = t.match(/^(#{1,3})\s+(.*)$/);
      if (m) { const n=m[1].length; out += "<h"+n+">"+escapeHtml(m[2])+"</h"+n+">"; }
      else out += "<p>"+escapeHtml(t).replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>")+"</p>";
    }
    if (inList) out += "</ul>";
    return out;
  };
  const wrapContent = (body) => "<div class='pdf-document' style='font-family:Arial,sans-serif;color:#172033;line-height:1.55;font-size:12px;direction:auto;overflow-wrap:anywhere'>"+body+"</div>";
  const show = (html) => {
    preparedHtml = wrapContent(html);
    preview.innerHTML = preparedHtml;
    previewWrap.hidden = false;
    convertBtn.disabled = false;
  };
  const reset = () => {
    selectedFile = null; preparedHtml = ""; input.value = "";
    panel.hidden = true; zone.hidden = false; previewWrap.hidden = true;
    convertBtn.disabled = true; progress.hidden = true;
    if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = ""; }
    setStatus("اختر ملفاً للبدء.");
  };
  const loadFile = async (file) => {
    if (!file) return;
    const ext = extOf(file.name);
    if (!allowed.has(ext)) { setStatus("هذه الصيغة غير مدعومة حالياً."); return; }
    if (file.size > 50 * 1024 * 1024) { setStatus("حجم الملف يتجاوز الحد الحالي (50 MB)."); return; }
    reset(); selectedFile = file;
    zone.hidden = true; panel.hidden = false;
    $("fileName").textContent = file.name;
    $("fileDetails").textContent = formatBytes(file.size) + " · جارٍ تجهيز المعاينة";
    $("fileSymbol").textContent = ext.toUpperCase().slice(0,4);
    setStatus("جارٍ قراءة الملف...");
    try {
      let html = "";
      if (ext === "docx") {
        if (!window.mammoth) throw new Error("مكتبة DOCX لم تُحمّل. تحقق من اتصال الإنترنت ثم أعد تحميل الصفحة.");
        const buffer = await file.arrayBuffer();
        const result = await mammoth.convertToHtml({arrayBuffer:buffer});
        html = result.value || "<p>المستند لا يحتوي على نص قابل للعرض.</p>";
      } else if (["xlsx","xls","csv"].includes(ext)) {
        if (!window.XLSX) throw new Error("مكتبة الجداول لم تُحمّل. تحقق من اتصال الإنترنت.");
        const buffer = await file.arrayBuffer();
        const workbook = ext === "csv" ? XLSX.read(await file.text(), {type:"string"}) : XLSX.read(buffer, {type:"array"});
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        html = "<h2>"+escapeHtml(workbook.SheetNames[0] || "Sheet 1")+"</h2>"+XLSX.utils.sheet_to_html(sheet);
        if (workbook.SheetNames.length > 1) html += "<p style='color:#64748b'>تم تجهيز الورقة الأولى فقط من أصل "+workbook.SheetNames.length+" أوراق.</p>";
      } else if (ext === "txt") {
        html = "<pre style='white-space:pre-wrap;font-family:Arial,sans-serif'>"+escapeHtml(await file.text())+"</pre>";
      } else if (ext === "md") {
        html = markdownToHtml(await file.text());
      } else if (["html","htm"].includes(ext)) {
        html = safeHtml(await file.text());
      } else if (["png","jpg","jpeg","webp","svg"].includes(ext)) {
        const data = await new Promise((resolve,reject) => {
          const reader = new FileReader(); reader.onload=()=>resolve(reader.result); reader.onerror=reject; reader.readAsDataURL(file);
        });
        html = "<div style='text-align:center'><img src='"+data+"' style='max-width:100%;max-height:1000px;object-fit:contain' alt='صورة مرفقة'></div>";
      } else {
        html = "<div style='padding:28px;text-align:center'><h2>الملف جاهز للتحويل</h2><p>المعاينة المباشرة غير متاحة لهذه الصيغة. سيعالج محرك PDF FAST الملف عند بدء التحويل.</p></div>";
      }
      show(html);
      $("fileDetails").textContent = formatBytes(file.size) + " · جاهز";
      $("outputName").value = file.name.replace(/\.[^.]+$/,"").replace(/[\\/:*?"<>|]/g,"-").slice(0,70) || "PDF-FAST-document";
      setStatus("تم تجهيز الملف. راجع المعاينة ثم اضغط تحويل وتنزيل PDF.");
    } catch (err) {
      selectedFile = null; convertBtn.disabled = true;
      setStatus(err.message || "تعذر قراءة الملف. جرّب صيغة أخرى.");
    }
  };

  input.addEventListener("change", e => loadFile(e.target.files[0]));
  $("removeFile").addEventListener("click", reset);
  ["dragenter","dragover"].forEach(name => zone.addEventListener(name, e => { e.preventDefault(); zone.classList.add("drag"); }));
  ["dragleave","drop"].forEach(name => zone.addEventListener(name, e => { e.preventDefault(); zone.classList.remove("drag"); }));
  zone.addEventListener("drop", e => loadFile(e.dataTransfer.files[0]));

  const API_BASE = "https://pdf-fast-converter-api.onrender.com";
  convertBtn.addEventListener("click", async () => {
    if (!selectedFile) return;
    const baseName = ($("outputName").value.trim() || "PDF-FAST-document").replace(/\.pdf$/i,"").replace(/[\\/:*?"<>|]/g,"-");
    const form = new FormData();
    form.append("file", selectedFile, selectedFile.name);
    convertBtn.disabled = true;
    progress.hidden = false;
    setStatus("جارٍ إرسال الملف إلى محرك التحويل الآمن... قد يستغرق بدء الخدمة لحظات.");
    try {
      const response = await fetch(API_BASE + "/api/convert", {method:"POST", body:form});
      if (!response.ok) {
        let message = "تعذر تحويل الملف.";
        try { const data = await response.json(); message = data.detail || message; } catch (_) {}
        throw new Error(message);
      }
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength < 8) throw new Error("الملف المستلم فارغ أو غير مكتمل. لم يبدأ التنزيل.");
      const signature = new TextDecoder().decode(new Uint8Array(buffer, 0, 5));
      if (signature !== "%PDF-") throw new Error("الخادم لم يُرجع ملف PDF صالحاً. لم يبدأ التنزيل.");
      const blob = new Blob([buffer], {type:"application/pdf"});
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = (baseName || "PDF-FAST-document") + ".pdf";
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      setStatus("تم إنشاء ملف PDF والتحقق من صيغته. بدأ تنزيله على جهازك.");
    } catch (err) {
      setStatus((err.message || "تعذر الاتصال بمحرك التحويل.") + " إذا كانت الخدمة تستيقظ من وضع الخمول، انتظر قليلاً ثم أعد المحاولة.");
    } finally {
      progress.hidden = true;
      convertBtn.disabled = !selectedFile;
    }
  });
})();