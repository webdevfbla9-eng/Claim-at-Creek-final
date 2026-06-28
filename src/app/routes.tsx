import { createBrowserRouter } from "react-router";
import LoginPage from "./pages/LoginPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import StudentDashboard from "./pages/StudentDashboard";
import SearchPage from "./pages/SearchPage";
import AdminDashboard from "./pages/AdminDashboard";
import QRCodesPage from "./pages/QRCodesPage";
import CampusMapPage from "./pages/CampusMapPage";
import ItemPublicPage from "./pages/ItemPublicPage";
import QRCodeInfoPage from "./pages/QRCodeInfoPage";

export const router = createBrowserRouter([
  { path: "/", Component: LoginPage },
  { path: "/forgot-password", Component: ForgotPasswordPage },
  { path: "/dashboard", Component: StudentDashboard },
  { path: "/student/dashboard", Component: StudentDashboard },
  { path: "/student/search", Component: SearchPage },
  { path: "/admin-dashboard", Component: AdminDashboard },
  { path: "/admin/dashboard", Component: AdminDashboard },
  { path: "/qr-codes", Component: QRCodesPage },
  { path: "/campus-map", Component: CampusMapPage },
  { path: "/item/:id", Component: ItemPublicPage },
  { path: "/qr-codeinfo/:id", Component: QRCodeInfoPage },
]);
