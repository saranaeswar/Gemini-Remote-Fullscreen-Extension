# Gemini Remote Browser Fullscreen

Expand Gemini's embedded remote browser (`gemini.google.com`) to true fullscreen with zero black side bars or preserved aspect ratio, draggable floating controls, and keyboard shortcuts.

**Developed by Saranaeswar S**

---

## Supported Browsers

This extension is built for **desktop Chromium-based browsers**:

| Browser | Supported | Extensions Page URL |
| :--- | :--- | :--- |
| **Google Chrome** (v105+) | Yes | `chrome://extensions` |
| **Microsoft Edge** | Yes | `edge://extensions` |
| **Brave** | Yes | `brave://extensions` |
| **Arc** | Yes | `arc://extensions` (or `chrome://extensions`) |
| **Opera** | Yes | `opera://extensions` |
| **Vivaldi** | Yes | `vivaldi://extensions` |
| **Firefox / Safari / Mobile Browsers** | No | Not supported (uses Chromium extension APIs) |

---

## How to Install the Extension from GitHub

You do **not** need Node.js or any build step to install the Chrome extension directly from GitHub—all ready-to-load extension files live inside the **`public/extension`** folder.

### Option A: Download ZIP from GitHub (No Git Required)

1. Open the GitHub repository page in your browser.
2. Click the green **`<> Code`** button and select **`Download ZIP`**.
3. Extract the downloaded `.zip` file to a permanent location on your computer (for example, `Documents/gemini-remote-browser-fullscreen/`).
   - *Do not delete this folder after installing, as Chrome loads unpacked extensions directly from disk.*
4. Open a new browser tab and go to:
   - Chrome: `chrome://extensions`
   - Edge: `edge://extensions`
   - Brave: `brave://extensions`
5. Turn **ON** **Developer mode** (toggle switch in the top-right corner).
6. Click **Load unpacked** (top-left toolbar).
7. Inside the extracted repository folder, open and select the **`public/extension`** subfolder (this is the folder that contains `manifest.json`).
8. Click **Select Folder** (or **Open**). The extension is now installed.

### Option B: Clone with Git

```bash
git clone <YOUR_GITHUB_REPO_URL>
```

Then follow Steps 4–8 above and select the **`public/extension`** directory inside the cloned repository.

### Option C: Download Packaged Extension from the Website

If you are using the deployed companion web app:

1. Click **Download Extension .zip**.
2. Extract the downloaded `gemini-remote-browser-fullscreen.zip` into a permanent folder.
3. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select the extracted **`gemini-remote-fullscreen`** folder.

---

## Pinning the Extension to Your Toolbar

1. Click the **Extensions (puzzle piece)** icon in the top-right corner of Chrome.
2. Find **Gemini Remote Browser Fullscreen** and click the **Pin** icon so the popup controls are always one click away.

---

## How to Use on Gemini (`gemini.google.com`)

1. Open **[gemini.google.com](https://gemini.google.com/)** and run a prompt or task that opens Gemini's remote browser.
2. As soon as the remote browser appears on the page, a floating **`FULLSCREEN`** button automatically appears (detected via `MutationObserver`).
3. **Enter / Exit Fullscreen:**
   - **Click** the floating **`FULLSCREEN`** button, **or**
   - Press **`Alt + Shift + F`** on your keyboard, **or**
   - Click **Toggle Fullscreen** inside the extension toolbar popup.
   - Press **`Esc`** (or **`Alt + Shift + F`**) at any time to exit fullscreen.
   - By default, fullscreen automatically crops the top URL/title bar, hides **"Take control"**, and hides the round **`<` `>`** screenshot navigation arrows (and restores them when you exit).
4. **Move the Button Anywhere:**
   - **Click and drag** the floating button to any corner or edge of the screen. Its coordinates are automatically saved and remembered across reloads.

---

## Extension Popup Settings

Click the pinned extension icon in your browser toolbar to manage preferences (saved automatically via `chrome.storage.local`):

- **Enable Extension:** Turns the green floating button and fullscreen integration on or off on Gemini tabs without uninstalling.
- **Fullscreen Scaling:**
  - **Cover (No Bars, No Distortion) — Default:** Reads the real remote screen size (`canvas.width/height`, `video.videoWidth/videoHeight`, or `img.naturalWidth/naturalHeight`) and scales uniformly on both axes to fill the monitor edge-to-edge with zero distortion.
  - **Fit (Bars Allowed):** Scales uniformly so the entire uncropped frame stays visible inside black bars.
- **Fullscreen Cleanup & Control Bar (Saved via `chrome.storage.local`):**
  - **Cover / Fit:** Mutually exclusive scaling toggles (`Cover: ON`, `Fit: OFF` by default).
  - **Crop small bar (`6.2%`):** Independent toggle (`ON` by default) to crop Chromium's title + address bar uniformly.
  - **Crop tabs + URL (`8.3%`):** Independent toggle (`OFF` by default) to crop Chrome's tab strip + address bar uniformly.
  - **Hide "Take control":** Independent toggle (`ON` by default) hiding the control task button only during fullscreen.
  - **Hide `< >` arrows:** Independent toggle (`ON` by default) hiding the round `<` `>` screenshot arrows only during fullscreen.
- **Toggle Fullscreen:** Enters or exits fullscreen on the active Gemini tab.
- **Reset Button Position:** Snaps the draggable button back to the default top-center position.
- **Keyboard Shortcut:** Displays your active shortcut (default `Alt+Shift+F`). Click **Customize** to copy `chrome://extensions/shortcuts` and paste it into your address bar to bind any key combination you prefer.

---

## Running or Deploying the Companion Website

The repository root also contains the interactive simulator and extension downloader website built with React, TypeScript, Tailwind CSS, and Vite.

### Local Development

```bash
npm install
npm run dev
```

### Production Build & Type Check

```bash
npm run lint
npm run build
```

### Vercel Deployment

- **Framework Preset:** `Vite`
- **Root Directory:** `./`
- **Install Command:** `npm install`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variables:** None required
