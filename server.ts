import express from "express";
import { createServer as createViteServer } from "vite";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // --- API Routes ---
  const DB_FILE = path.join(__dirname, "db.json");
  let globalState: any = { teachers: [], courses: [], activities: [], studentProfiles: [] };

  if (fs.existsSync(DB_FILE)) {
    try {
      globalState = JSON.parse(fs.readFileSync(DB_FILE, "utf-8"));
    } catch (e) {
      console.error("Error reading db.json:", e);
    }
  }

  app.get("/api/state", (req, res) => {
    res.json(globalState);
  });

  app.post("/api/state", (req, res) => {
    const newState = req.body;
    
    // Merge logic: prioritize server state for existing items, add new ones.
    // Actually, for simplicity in this prototype, let's merge arrays by ID.
    
    const mergeArrays = (serverArr: any[], clientArr: any[]) => {
      const map = new Map(serverArr.map(item => [item.id || item.studentId || item.code, item]));
      clientArr.forEach(item => {
        const id = item.id || item.studentId || item.code;
        if (id) {
            // If exists, update only if client has newer data? Or just overwrite?
            // Let's overwrite for now as the client is the source of truth for updates.
            map.set(id, item);
        }
      });
      return Array.from(map.values());
    };

    // For teachers and courses, we assume the client (Admin/Teacher) has the authoritative list,
    // so we overwrite to support deletions.
    if (newState.teachers) globalState.teachers = newState.teachers;
    if (newState.courses) globalState.courses = newState.courses;
    
    // For activities and profiles, we merge to prevent data loss from concurrent student updates.
    if (newState.activities) globalState.activities = mergeArrays(globalState.activities || [], newState.activities);
    if (newState.studentProfiles) globalState.studentProfiles = mergeArrays(globalState.studentProfiles || [], newState.studentProfiles);

    fs.writeFileSync(DB_FILE, JSON.stringify(globalState, null, 2));
    res.json({ success: true, state: globalState });
  });

  // --- Vite Middleware ---
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
