# PDF FAST Conversion API

Dockerized FastAPI conversion service using LibreOffice and Pillow.

Supported inputs: PDF, DOC, DOCX, ODT, RTF, TXT, MD, HTML, HTM, XLS, XLSX, ODS, CSV, PPT, PPTX, ODP, PNG, JPG, JPEG, WEBP, TIFF, BMP.

Maximum upload defaults to 50 MB. Conversion timeout defaults to 90 seconds. Files are written to a temporary per-request directory; configure ephemeral container storage and do not persist uploads.

Endpoints: GET /health and POST /api/convert with multipart field named file.

Password-protected, corrupted, macro-enabled, SVG, and uncommon proprietary formats may not convert. PDF inputs are passed through unchanged.
