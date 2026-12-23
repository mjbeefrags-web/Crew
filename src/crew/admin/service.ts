/** The console's data source. Kept out of app/services.ts so shoppers never
 *  download the admin code. */
import { API_MODE } from "../../config/runtime";
import type { AdminService } from "../../services/adminService";
import { apiAdminService } from "../../services/apiAdminService";
import { mockAdminService } from "../../services/mockAdminService";

export const adminService: AdminService = API_MODE
  ? apiAdminService
  : mockAdminService;
