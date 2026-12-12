import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { byUser, rateLimit } from "../middleware/rateLimit.js";
import { imageUpload, publicUrl } from "../middleware/upload.js";
import { AppError } from "../utils/AppError.js";
import adminRoutes from "./admin/index.js";
import authRoutes from "./auth.routes.js";
import catalogRoutes from "./catalog.routes.js";
import customerRoutes from "./customer.routes.js";
import healthRoutes from "./health.routes.js";

const router = Router();

router.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Starhoreca API is running",
    endpoints: {
      health: "/api/health",
      auth: "/api/auth",
      catalog: "/api/catalog",
      customer: "/api/customer",
      admin: "/api/admin",
    },
  });
});

router.use("/health", healthRoutes);
router.use("/auth", authRoutes);
router.use("/catalog", catalogRoutes);
router.use("/customer", customerRoutes);
router.use("/admin", adminRoutes);

/** Image upload for the admin panel (product, category and banner images). Returns a URL. */
router.post("/uploads", requireAuth("admin"), rateLimit("upload", 60, 3600, byUser), imageUpload, (req, res) => {
  if (!req.file) throw new AppError("No file uploaded (field name: file)", 400);
  res.status(201).json({ success: true, url: publicUrl(req.file.filename) });
});

export default router;
