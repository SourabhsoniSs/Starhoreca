import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { enforceAdminAccess } from "../../services/access.js";
import { auditTrail } from "../../services/audit.js";
import bulk from "./bulk.js";
import catalog from "./catalog.js";
import content from "./content.js";
import finance from "./finance.js";
import orders from "./orders.js";
import people from "./people.js";
import purchases from "./purchases.js";
import reports from "./reports.js";
import standing from "./standing.js";
import support from "./support.js";
import team from "./team.js";

const router = Router();
router.use(requireAuth("admin"), enforceAdminAccess, auditTrail);
router.use(team, bulk, catalog, content, people, orders, standing, finance, purchases, support, reports);

export default router;
