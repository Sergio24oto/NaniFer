import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { LayoutGrid, ClipboardList, Coffee, ReceiptText, Banknote, ChefHat, Users, Package, Smartphone, Menu as MenuIcon, X } from "lucide-react";
import { useStore, configure, refresh, login, logout } from "./store";
import Menu from "./pages/DigitalMenu";
import MenuManagement from "./pages/MenuManagement";
import UsersManagement from "./pages/UsersManagement";
import "./digital-menu.css";
import Sales from "./pages/Sales";
import CashDrawer from "./pages/CashDrawer";
import Counter from "./pages/Counter";
import Stock from "./pages/Stock";
import "./stock.css";
import "./sales.css";
import { Salon, Account, Kitchen } from "./pages/Staff";
import "./style.css";
import "./brand.css";
import "./attention.css";
import "./admin-sidebar.css";
import Brand from "./Brand";

function Login() {
  const [username, setUsername] = useState("mozas");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <main className="login brand-login">
      <div className="login-photo">
        <img
          src="/brand/interior.jpg"
          alt="El salón renovado de NaniFer Café Bar - Heladería con lámparas de mimbre y pared de ladrillo"
        />
        <div>
          <span>BIENVENIDOS A NANIFER</span>
          <h2>
            Los mejores momentos
            <br />
            se viven y se comparten.
          </h2>
        </div>
      </div>
      <div className="panel">
        <Brand />
        <span className="eyebrow">ESPACIO DEL PERSONAL</span>
        <h1>Iniciar sesión</h1>
        <p>Elegí tu perfil o ingresá tu usuario y contraseña.</p>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 8,
            marginBottom: 14,
          }}
        >
          <button
            type="button"
            onClick={() => {
              setUsername("mozas");
              setError("");
            }}
            style={{
              padding: "10px 12px",
              borderRadius: 10,
              border:
                username.trim().toLowerCase() === "mozas"
                  ? "2px solid #3b2417"
                  : "1px solid #d6cec2",
              background:
                username.trim().toLowerCase() === "mozas"
                  ? "#f5efe6"
                  : "#ffffff",
              color: "#2b1b10",
              fontWeight: 700,
              fontSize: 13.5,
              cursor: "pointer",
            }}
          >
            👤 Mozas
          </button>
          <button
            type="button"
            onClick={() => {
              setUsername("administrador");
              setError("");
            }}
            style={{
              padding: "10px 12px",
              borderRadius: 10,
              border:
                username.trim().toLowerCase() === "administrador"
                  ? "2px solid #d9a94b"
                  : "1px solid #d6cec2",
              background:
                username.trim().toLowerCase() === "administrador"
                  ? "#fffaf0"
                  : "#ffffff",
              color: "#4a2c11",
              fontWeight: 700,
              fontSize: 13.5,
              cursor: "pointer",
            }}
          >
            👑 Dueña / Admin
          </button>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            setBusy(true);
            setError("");
            try {
              await login(username, password);
              setPassword("");
            } catch (e) {
              setError(e.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Usuario
            <input
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
          <label>
            Contraseña
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && (
            <p className="note" role="alert">
              {error}
            </p>
          )}
          <button className="primary full" disabled={busy}>
            {busy ? "Ingresando…" : "Ingresar"}
          </button>
        </form>
      </div>
    </main>
  );
}

function App() {
  const s = useStore();
  const [path, setPath] = useState(location.pathname);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const publicView = path.startsWith("/mesa");
  const m = path.match(/^\/mesa\/(\d+)\/?$/);
  const table = m ? Number(m[1]) : null;
  const valid = Boolean(table && table >= 1);
  const accountMatch = path.match(/^\/(?:atencion\/mesas|salon)\/(\d+)\/?$/);
  const accountTable = accountMatch ? Number(accountMatch[1]) : null;
  const kitchen = path === "/atencion/comandera" || path === "/comandera" || path === "/cocina";
  useEffect(() => {
    const handler = () => setPath(location.pathname);
    window.addEventListener("popstate", handler);
    return () => window.removeEventListener("popstate", handler);
  }, []);
  useEffect(
    () =>
      configure(
        publicView ? "public" : "staff",
        publicView && valid ? table : null,
      ),
    [publicView, table, valid],
  );
  function nav(p, confirmation = "") {
    setMessage(confirmation);
    setSidebarOpen(false);
    history.pushState({}, "", p);
    setPath(p);
    window.scrollTo(0, 0);
  }
  const ready = s.orders.filter(
    (o) => o.status === "listo para entregar",
  ).length;
  const isAdmin = s.user?.role === "admin";
  const useAdminSidebar = !publicView && !s.loading && isAdmin;

  const isNavActive = (p) => {
    if (p === "/atencion") {
      return path === "/atencion" || path === "/" || accountTable != null || path === "/atencion/mostrador";
    }
    if (p === "/atencion/comandera") return path === p || kitchen;
    return path === p;
  };

  const adminGroups = [
    {
      label: "OPERACIÓN",
      items: [
        ["/atencion", "Salón", LayoutGrid],
        ["/atencion/comandera", "Cocina", ChefHat],
        ["/atencion/caja", "Caja", Banknote],
        ["/atencion/ventas", "Ventas", ReceiptText],
      ],
    },
    {
      label: "CATÁLOGO",
      items: [
        ["/atencion/stock", "Stock", Package],
        ["/atencion/carta", "Gestionar carta", Coffee],
        ["/mesa/1", "Carta digital", Smartphone],
      ],
    },
    {
      label: "ADMINISTRACIÓN",
      items: [
        ["/atencion/usuarios", "Usuarios", Users],
      ],
    },
  ];

  const mainContent = (
    <>
      {s.connected === false && (
        <div className="alert" role="alert">
          Sin conexión con el servidor. Los datos pueden estar desactualizados;
          no se confirmarán operaciones sin respuesta.
          <button onClick={() => void refresh()}>Reintentar</button>
        </div>
      )}
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      {s.loading ? (
        <main>
          <p role="status">Consultando al servidor…</p>
        </main>
      ) : publicView ? (
        valid ? (
          <Menu key={table} table={table} />
        ) : (
          <main><h1>Enlace de mesa inválido</h1><p>Escaneá el QR de tu mesa o consultá a la moza.</p></main>
        )
      ) : !s.user ? (
        <Login />
      ) : path === "/atencion/caja" ? (
        <CashDrawer />
      ) : path === "/atencion/carta" ? (
        <MenuManagement />
      ) : path === "/atencion/usuarios" && isAdmin ? (
        <UsersManagement />
      ) : path === "/atencion/ventas" && isAdmin ? (
        <Sales />
      ) : path === "/atencion/stock" ? (
        <Stock />
      ) : path === "/atencion/mostrador" ? (
        <Counter nav={nav} />
      ) : kitchen ? (
        <Kitchen />
      ) : accountTable != null && accountTable >= 1 ? (
        <Account key={accountTable} table={accountTable} nav={nav} />
      ) : (
        <Salon nav={nav} message={message} />
      )}
      <footer>
        <span>NaniFer · Aplicación en desarrollo</span>
        <span>
          {s.connected
            ? "Conectado · actualización automática cada 4 s"
            : "Servidor no disponible"}
        </span>
      </footer>
    </>
  );

  if (useAdminSidebar) {
    return (
      <div className="admin-shell">
        {/* Barra superior compacta solo para celular */}
        <div className="admin-mobile-topbar">
          <button
            type="button"
            className="admin-mobile-menu-btn"
            onClick={() => setSidebarOpen(true)}
            aria-label="Abrir menú de administración"
          >
            <MenuIcon size={18} />
            Menú
          </button>
          <span className="admin-mobile-brand">
            <img src="/brand/logo.png" alt="NaniFer" />
            NANIFER · ADMIN
          </span>
        </div>

        <div
          className={`admin-sidebar-backdrop ${sidebarOpen ? "open" : ""}`}
          onClick={() => setSidebarOpen(false)}
        />

        <aside className={`admin-sidebar ${sidebarOpen ? "open" : ""}`} aria-label="Navegación de administración">
          <button
            type="button"
            className="admin-sidebar-close-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Cerrar menú"
          >
            <X size={18} />
          </button>

          <a
            className="admin-sidebar-brand"
            href="/atencion"
            onClick={(e) => {
              e.preventDefault();
              nav("/atencion");
            }}
          >
            <span className="admin-sidebar-logo-wrap">
              <img src="/brand/logo.png" alt="NaniFer · Café Bar - Heladería" />
            </span>
            <span className="admin-sidebar-title">NANIFER · ADMINISTRACIÓN</span>
          </a>

          <nav className="admin-sidebar-nav">
            {adminGroups.map((group) => (
              <div className="admin-nav-group" key={group.label}>
                <span className="admin-nav-group-label">{group.label}</span>
                {group.items.map(([p, label, Icon]) => (
                  <button
                    key={p}
                    type="button"
                    className={`admin-nav-item ${isNavActive(p) ? "active" : ""}`}
                    onClick={() => nav(p)}
                  >
                    <Icon size={17} />
                    <span>{label}</span>
                    {p.includes("comandera") && ready > 0 && (
                      <i className="admin-nav-badge">{ready}</i>
                    )}
                  </button>
                ))}
              </div>
            ))}
          </nav>

          <div className="admin-sidebar-footer">
            <div className="admin-profile-line">
              <span>👑 {s.user.name}</span>
              <small>Admin</small>
            </div>
            <button
              type="button"
              className="admin-logout-btn"
              onClick={async () => {
                try {
                  await logout();
                } catch (e) {
                  setError(e.message);
                }
              }}
              title="Cerrar sesión actual o cambiar de usuario"
            >
              Cerrar sesión
            </button>
          </div>
        </aside>

        <div className="admin-content-area">{mainContent}</div>
      </div>
    );
  }

  return (
    <>
      <header>
        <a
          className="brand"
          href={publicView ? "/mesa/" + (table || "") : "/atencion"}
          onClick={(e) => {
            e.preventDefault();
            nav(publicView ? "/mesa/" + (table || "") : "/atencion");
          }}
        >
          <Brand />
        </a>
        {!publicView && (
          <nav>
            {[
              ["/atencion", "Salón", LayoutGrid],
              ["/atencion/comandera", "Cocina", ChefHat],
              ["/atencion/caja", "Caja", Banknote],
              ["/atencion/stock", "Stock", LayoutGrid],
              ["/mesa/1", "Carta", Coffee],
              ["/atencion/carta", "Gestionar carta", Coffee],
            ].map(([p, label, Icon]) => (
              <button
                key={p}
                className={path === p || (p === "/atencion/comandera" && kitchen) ? "active" : ""}
                onClick={() => nav(p)}
              >
                <Icon size={17} />
                {label}
                {p.includes("comandera") && ready > 0 && <i>{ready}</i>}
              </button>
            ))}
          </nav>
        )}
        <span className="demo">Desarrollo · catálogo provisional</span>
        {!publicView && s.user && (
          <button
            className="text-button"
            onClick={async () => {
              try {
                await logout();
              } catch (e) {
                setError(e.message);
              }
            }}
            title="Cerrar sesión actual o cambiar de usuario (Mozas / Administrador)"
          >
            👤 {s.user.name} · Cambiar usuario / Salir
          </button>
        )}
      </header>
      {mainContent}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
