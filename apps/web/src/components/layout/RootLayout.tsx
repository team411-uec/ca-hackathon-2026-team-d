import { Outlet } from "react-router";
import { Breadcrumbs } from "./Breadcrumbs";
import { Header } from "./Header";

export function RootLayout() {
  return (
    <div className="app">
      <Header />
      <Breadcrumbs />
      <main>
        <Outlet />
      </main>
    </div>
  );
}
