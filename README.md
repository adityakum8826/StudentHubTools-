
# 🎓 Student Hub AI

**Student Hub AI** is a blazing-fast, completely offline desktop productivity suite built specifically for students. It combines timetable management, rich-text note-taking, GPA calculation, and a powerful Universal File Converter into a single, beautiful desktop application.

Built with Python, Flask, and PyWebView, it runs locally on your machine with zero server dependencies, storing all your data securely on your hard drive.

![Student Hub Dashboard](https://img.shields.io/badge/UI-TailwindCSS-38BDF8?style=flat-square&logo=tailwind-css)
![Python](https://img.shields.io/badge/Backend-Python_3.10+-3776AB?style=flat-square&logo=python)
![Status](https://img.shields.io/badge/Status-Active-success?style=flat-square)

---

## ✨ Key Features

* **⚡ Offline-First Architecture:** Zero database required. All data (Tasks, Notes, Schedule) is instantly mirrored to a local JSON file (`app_data.json`) via a custom JavaScript interceptor.
* **📊 Smart Dashboard:** A real-time command center showing priority tasks, today's schedule, current GPA, and a Quick Jot notepad.
* **📅 Visual Timetable:** Manage your daily activity blocks, classes, and study sessions with automatic AM/PM formatting.
* **📝 Rich-Text Notes:** A built-in word processor with pinning, word counts, and single-click `.txt` file exporting.
* **🔄 Universal Converter Engine:** A massive suite of local file converters including:
  * *Documents:* DOCX, PDF, TXT, RTF, ODT
  * *Spreadsheets:* XLSX, CSV, ODS
  * *Presentations:* PPTX, PPT, ODP
  * *Media:* Images (PNG, JPG, WEBP, SVG), Audio, and Video.
* **🧠 AI & OCR Tools:** Extract text from images using local OCR, or generate markdown summaries natively.
* **🔗 QR Utility:** Instantly generate QR codes for links, plain text, WiFi networks, and vCards, or upload screenshots to decode them.
* **🔔 Smart Notification Center:** A floating UI element that alerts you to high-priority tasks and daily schedule events.

---

## 🚀 Installation & Setup

Because this is a local desktop app, running it from the source code is incredibly simple.

**1. Clone the repository**
```bash
git clone [https://github.com/YOUR_USERNAME/StudentHubAI.git](https://github.com/YOUR_USERNAME/StudentHubAI.git)
cd StudentHubAI
2. Install Dependencies
Ensure you have Python installed, then run:

Bash
pip install -r requirements.txt
3. Launch the Application

Bash
python app.py
The app will automatically compile your cache folders and open as a native desktop window!

📦 Building an Executable (.exe)
Want to run the app without touching the terminal? You can compile it into a standalone Windows .exe using PyInstaller:

Bash
pip install pyinstaller
pyinstaller --noconfirm --onedir --windowed --add-data "templates;templates" --add-data "static;static" app.py
Navigate to dist/app/ and double-click app.exe to run.

🛠️ Tech Stack
Engine: Python, Flask, PyWebView

Frontend: Vanilla JavaScript, HTML5, Tailwind CSS

Data Storage: LocalStorage -> JSON Disk Mirroring (No SQL required)

Converters: Pandas, Pillow, PyPDF2, pdf2docx, EasyOCR


---

### 3. Create a `.gitignore` file (Crucial Step!)
Before uploading to GitHub, you need to tell Git **not** to upload your personal data, temporary files, or massive cache folders. 
Create a new text file in `D:\StudentHub` named exactly `.gitignore` (make sure there is a dot at the beginning) and paste this inside:

```text
# Python caches
__pycache__/
*.py[cod]
*$py.class

# Virtual environments
.venv/
venv/
env/

# PyInstaller builds
build/
dist/
*.spec

# User Personal Data & Uploads
app_data.json
app_cache/
uploads/

# OS generated files
.DS_Store
Thumbs.db