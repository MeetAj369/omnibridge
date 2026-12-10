# OmniBridge — Cross-OS Gadget Continuity & Spatial Proximity Ecosystem

OmniBridge unifies Windows, macOS, Android, and iPhone/iPad gadgets into a single browser-native + Node.js continuity mesh.

## Architecture Overview

1. **`server/` (MERN Core + Socket.io Mesh Hub):**
   - Generates ephemeral 6-character QR pairing rooms, validates `Host Agent` secrets, runs real-time spatial control routing (`< 20ms` on LAN), syncs clipboard & automation rules, and persists state in **MongoDB** (with automatic Local Memory Fallback if `MONGODB_URI` is empty).
2. **`host-agent/` (Windows/macOS Native OS Bridge):**
   - Runs locally on your laptop using Node.js 22+ and `@nut-tree-fork/nut-js` (prebuilt binaries—no `node-gyp` needed).
   - Moves the real OS cursor, executes mouse clicks/scrolls, triggers slideshow & media keys, locks the OS screen (`LockWorkStation` on Windows), mirrors the OS clipboard, and streams live CPU/RAM/Battery telemetry (`systeminformation`).
3. **`client/` (React + Vite + Tailwind Dual Interface):**
   - **Desktop Hub:** Guided 3-step onboarding bar, Dark/Light Theme toggle, QR Pairing Card (auto-detects LAN or Render HTTPS origin), Live 3D Phone Tilt Twin, **Wireless Phone Camera Studio (WebRTC + PNG Snapshot)**, **Hybrid File Teleport (WebRTC DataChannel + Encrypted Relay Fallback + SHA-256 verification)**, Universal Clipboard Bridge, Smart Auto-Actions (including Low-Battery Desktop Alert), and **Live Performance & Benchmarks Modal**.
   - **Mobile Spatial Remote:** 4-tab controller (**Mouse & Aim** Touchpad/Scroll/60Hz Gyro, **Slides & Lock**, **Files & Clip**, and **Camera** stream with front/back lens flip) + Dark/Light Mode.

---

## Quick Start (Windows PowerShell)

> Note: If PowerShell execution policy blocks `npm.ps1`, use `npm.cmd` as shown below.

### 1. Start the MERN Server (Terminal 1)
```powershell
cd m:\Projects\OmniBridge\server
npm.cmd run dev
```
*(Optional: Add your MongoDB Atlas or local MongoDB URI to `server/.env` under `MONGODB_URI=` to enable persistent MongoDB storage.)*

### 2. Start the Windows Host Agent (Terminal 2)
```powershell
cd m:\Projects\OmniBridge\host-agent
npm.cmd run dev
```

### 3. Start the React Frontend (Terminal 3)
```powershell
cd m:\Projects\OmniBridge\client
npm.cmd run dev
```
Open `http://localhost:5173` on your laptop, then scan the QR code with your phone camera (on the same Wi-Fi network) to pair!

---

## Unlocking 60Hz Gyroscope Air-Mouse on iPhone & Android (HTTPS Mode)

Mobile browsers require an **HTTPS Secure Context** to read `DeviceOrientation` gyroscope sensors or webcam streams over non-localhost addresses:
- **Touchpad, Left/Right Click, Scroll, Slides, Media, Clipboard, and OS Screen Lock** work **immediately** over local `http://<LAN_IP>:5173`.
- To also unlock **60Hz Gyroscope Air-Mouse** on iPhone/Android:
  1. Run a free single-port HTTPS tunnel: `cloudflared tunnel --url http://localhost:5173` (or `npm.cmd run dev:https` for Vite local self-signed SSL).
  2. Paste the `https://...` URL into the **Optional HTTPS Tunnel URL** field on the Desktop QR card.
  3. Scan the updated QR code with your phone!

---

## Deploying Online to Render (Single-Origin HTTPS + WebSockets)

OmniBridge includes a ready-to-use `render.yaml` Blueprint that builds `client/dist` and serves both the React UI and the Express + Socket.io hub from one HTTPS Render Web Service:

1. Push this repo to GitHub (`git remote add origin <your-repo-url>` -> `git push -u origin main`).
2. In **Render Dashboard** (`https://dashboard.render.com`), click **New -> Blueprint** (or **New -> Web Service**):
   - **Build Command:** `npm run render-build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
   - **Environment Variables:**
     - `HOST_AGENT_SECRET`: auto-generated (or choose a strong secret)
     - `MONGODB_URI`: *(optional)* your MongoDB Atlas URI
3. Once deployed (`https://<your-service>.onrender.com`), update `host-agent/.env` on your Windows laptop:
   ```env
   SERVER_URL=https://<your-service>.onrender.com
   HOST_AGENT_SECRET=<same-secret-from-render>
   DEVICE_NAME=Meet-ASUS-Laptop
   ```
4. Run `cd m:\Projects\OmniBridge\host-agent; npm.cmd run dev` on your laptop, open your Render URL in Chrome, and scan the QR code from any phone on Wi-Fi or 4G/5G!
