# શુભ લગ્ન વર્ષગાંઠ — Gujarati Anniversary Website

A warm, traditional Gujarati wedding anniversary celebration website built with **HTML, CSS, JavaScript, Node.js, and npm**, ready to host for free on **GitHub Pages**, with a **hidden Administrator-only Admin Panel** to upload photos and customize anniversary details.

## ✨ Key Features
- **100% Gujarati Public Website (`index.html`)**:
  - Royal maroon & gold Gujarati festive design with decorative Toran, glowing celebration countdown for **3 December**, family wishes, love journey timeline, and interactive photo gallery with Lightbox.
  - **No Admin link or button anywhere on the public site** — visitors only see the celebration website.
- **Hidden Admin Panel (`/admin.html`)**:
  - Accessible **only** by navigating directly to `/admin.html` and entering the **Admin Password**.
  - **Add & Delete Photos**: Automatically optimizes photos and reflects them on the website.
  - **Edit Names, Date, Years & Family Message**: Update everything in Gujarati without touching code.
  - **Dual Mode**:
    1. **Local Node.js Mode (`npm start`)**: Saves photos directly to `uploads/` and updates `data/gallery.json` & `data/site-data.json`.
    2. **GitHub Pages Live Mode**: Enter your GitHub Personal Access Token once inside the Admin Panel (stored only in your browser's `localStorage`) so uploading photos directly commits them to your GitHub repo and updates the live GitHub Pages site for all visitors.

---

## 🚀 Quick Start (Local Node.js)

1. Start the Node.js server:
   ```bash
   npm start
   ```
2. Open the public Gujarati website:
   - `http://localhost:3000`
3. Open the hidden Admin Panel (only for you):
   - `http://localhost:3000/admin.html`
   - Default Admin Password: **`admin123`**

### 🔑 Change the Admin Password (Recommended Before Hosting!)
Run:
```bash
npm run set-password YOUR_NEW_PASSWORD
```
(Or change it from inside `/admin.html` after logging in.)

### 🏗️ Verify & Build Static Bundle
```bash
npm run build
```

### 🧪 Run Tests
```bash
npm test
```

---

## 🌐 Host on GitHub Pages (Free)

1. Push all files in this folder to a GitHub repository (e.g., `anniversary-website`).
   ```bash
   git init
   git add .
   git commit -m "Gujarati anniversary website"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
2. On GitHub:
   - Go to **Settings → Pages**
   - Under **Build and deployment**, select **Deploy from a branch**
   - Select **Branch: `main`** and **Folder: `/ (root)`**, then click **Save**.
3. Your public website will be live at:
   - `https://<your-username>.github.io/<your-repo>/`
4. Your hidden Admin Panel will be at:
   - `https://<your-username>.github.io/<your-repo>/admin.html`

### 📸 Uploading Photos Directly on GitHub Pages
1. Open `https://<your-username>.github.io/<your-repo>/admin.html` and log in with your Admin Password.
2. In the **GitHub Pages Sync** box at the top, enter:
   - **GitHub Username** & **Repository Name**
   - **Personal Access Token** (create a classic PAT with `repo` scope, or fine-grained token with `Contents: Read and write` for this repo).
3. Click **GitHub સેટિંગ્સ સાચવો**.
4. Now upload any photo — it automatically commits to `uploads/` and `data/gallery.json`, and appears live on the public website for everyone in ~30 seconds!
# mon-dad-anniversary
# mon-dad-anniversary
