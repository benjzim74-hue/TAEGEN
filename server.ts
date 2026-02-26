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

  app.post("/api/login", (req, res) => {
    const { code, role } = req.body;
    
    if (!code) return res.status(400).json({ error: "Código requerido" });

    // 1. ADMIN LOGIN
    if (role === 'ADMIN') {
        if (code === 'TDBDZ26' || code === 'ETPF26') {
            return res.json({ 
                success: true, 
                user: { id: 'admin-main', name: 'Organizador TAEGEN', role: 'ADMIN' } 
            });
        }
        return res.status(401).json({ error: "Código de Organizador incorrecto" });
    }

    // 2. TEACHER LOGIN
    if (role === 'TEACHER') {
        const teacher = globalState.teachers?.find((t: any) => t.loginCode === code && t.isActive !== false);
        if (teacher) {
            return res.json({ success: true, user: teacher });
        }
        return res.status(401).json({ error: "Código de Docente no válido o inactivo" });
    }

    // 3. STUDENT LOGIN
    if (role === 'STUDENT') {
        // Buscar el código en todos los cursos
        let foundStudent = null;
        let foundCourse = null;

        if (globalState.courses) {
            for (const course of globalState.courses) {
                if (course.studentMappings) {
                    const mapping = course.studentMappings.find((m: any) => m.code === code);
                    if (mapping) {
                        foundStudent = mapping;
                        foundCourse = course;
                        break;
                    }
                }
            }
        }

        if (foundStudent) {
            return res.json({ 
                success: true, 
                user: { 
                    id: foundStudent.code, 
                    name: foundStudent.name, 
                    role: 'STUDENT',
                    courseId: foundCourse.id 
                } 
            });
        }
        return res.status(401).json({ error: "Código de Alumno no encontrado" });
    }

    return res.status(400).json({ error: "Rol no válido" });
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
