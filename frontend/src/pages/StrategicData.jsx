import React from "react";
import { Smartphone, Users, TrendingUp, Clock, MapPin, Layers, BarChart3, Sparkles } from "lucide-react";
import { money } from "../domain";

const formatDay = (value) => value?.split("-").reverse().join("/") || value;

export default function StrategicData({ data, loading, error }) {
  if (error) {
    return (
      <section className="panel" style={{ padding: "20px" }}>
        <p className="alert" role="alert" style={{ margin: 0 }}>
          {error}
        </p>
      </section>
    );
  }

  if (loading && !data) {
    return (
      <section className="panel" style={{ padding: "28px", textAlign: "center", color: "#70645d" }}>
        Calculando datos estratégicos del período…
      </section>
    );
  }

  if (!data) return null;

  const { funnel = {}, comparison = {}, sectors = [], shifts = [], topCategories = [], topTables = [], daily = [] } = data;

  const maxCategoryViews = Math.max(1, ...topCategories.map((c) => c.views || 0));
  const totalSectorScans = sectors.reduce((n, s) => n + (s.scans || 0), 0);
  const totalSectorQrOrders = sectors.reduce((n, s) => n + (s.qrOrders || 0), 0);
  const ticketDiff = (comparison.qrAvgTicket || 0) - (comparison.salonAvgTicket || 0);
  const ticketDiffPct =
    comparison.salonAvgTicket > 0
      ? Math.round((ticketDiff / comparison.salonAvgTicket) * 100)
      : null;

  const funnelBase = Math.max(1, funnel.scanSessions || 0, funnel.qrOrderDevices || 0);
  const funnelSteps = [
    {
      label: "1. Escanearon el QR (abrieron la carta)",
      value: funnel.scanSessions || 0,
      sub: `${funnel.uniqueDevices || 0} celular${funnel.uniqueDevices === 1 ? "" : "es"} único${funnel.uniqueDevices === 1 ? "" : "s"}`,
      pct: funnel.scanSessions > 0 ? 100 : 0,
      color: "#6366f1",
      bg: "#eef2ff",
    },
    {
      label: "2. Tocaron + para agregar al carrito",
      value: funnel.cartAddSessions || 0,
      sub: funnel.scanSessions > 0 ? `${funnel.cartRatePct || 0}% de los que escanearon` : "Sin escaneos registrados aún",
      pct: funnel.scanSessions > 0 ? Math.min(100, Math.round(((funnel.cartAddSessions || 0) / funnelBase) * 100)) : 0,
      color: "#f59e0b",
      bg: "#fffbeb",
    },
    {
      label: "3. Enviaron pedido desde el celular (QR)",
      value: funnel.qrOrdersCount || 0,
      sub:
        funnel.scanSessions > 0
          ? `${funnel.conversionPct || 0}% de conversión (${funnel.qrUniqueVisits || 0} mesa${funnel.qrUniqueVisits === 1 ? "" : "s"})`
          : `${funnel.qrUniqueVisits || 0} mesa${funnel.qrUniqueVisits === 1 ? "" : "s"} atendida${funnel.qrUniqueVisits === 1 ? "" : "s"} por QR`,
      pct: funnel.scanSessions > 0 ? Math.min(100, Math.round((funnel.conversionPct || 0))) : funnel.qrOrdersCount > 0 ? 100 : 0,
      color: "#16a34a",
      bg: "#f0fdf4",
    },
    {
      label: "4. Tocaron «Llamar a la moza» desde el QR",
      value: funnel.callsCount || 0,
      sub: "Prefirieron asistencia en mesa desde la carta digital",
      pct: funnel.scanSessions > 0 ? Math.min(100, Math.round(((funnel.callsCount || 0) / funnelBase) * 100)) : 0,
      color: "#ea580c",
      bg: "#fff7ed",
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {/* Nota de transparencia anti-staff */}
      <div
        style={{
          background: "#f8fafc",
          border: "1px solid #dce3ec",
          borderRadius: "12px",
          padding: "11px 16px",
          fontSize: "13px",
          color: "#475569",
          display: "flex",
          alignItems: "center",
          gap: "10px",
          flexWrap: "wrap",
        }}
      >
        <Sparkles size={16} color="#6366f1" style={{ flexShrink: 0 }} />
        <span>
          <strong>Medición limpia:</strong> los escaneos desde la computadora del mostrador o dispositivos logueados como personal se excluyen automáticamente para reflejar solo clientes reales.
        </span>
      </div>

      {/* KPIs Principales */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
          gap: "12px",
        }}
      >
        <div className="panel" style={{ padding: "16px", borderLeft: "4px solid #6366f1" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#4f46e5", fontSize: "12px", fontWeight: 800, textTransform: "uppercase" }}>
            <Smartphone size={15} /> Escaneos QR
          </div>
          <div style={{ fontSize: "28px", fontWeight: 800, color: "#1e1b4b", margin: "4px 0" }}>
            {funnel.scanSessions || 0}
          </div>
          <small style={{ color: "#64748b" }}>
            {funnel.uniqueDevices || 0} celular{funnel.uniqueDevices === 1 ? "" : "es"} distinto{funnel.uniqueDevices === 1 ? "" : "s"}
          </small>
        </div>

        <div className="panel" style={{ padding: "16px", borderLeft: "4px solid #16a34a" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#15803d", fontSize: "12px", fontWeight: 800, textTransform: "uppercase" }}>
            <TrendingUp size={15} /> Conversión QR
          </div>
          <div style={{ fontSize: "28px", fontWeight: 800, color: "#14532d", margin: "4px 0" }}>
            {funnel.scanSessions > 0 ? `${funnel.conversionPct || 0}%` : "—"}
          </div>
          <small style={{ color: "#64748b" }}>
            {funnel.qrOrdersCount || 0} pedido{funnel.qrOrdersCount === 1 ? "" : "s"} enviados desde QR
          </small>
        </div>

        <div className="panel" style={{ padding: "16px", borderLeft: "4px solid #d97706" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#b45309", fontSize: "12px", fontWeight: 800, textTransform: "uppercase" }}>
            <Users size={15} /> Adopción en Mesas
          </div>
          <div style={{ fontSize: "28px", fontWeight: 800, color: "#451a03", margin: "4px 0" }}>
            {comparison.qrAdoptionPct || 0}%
          </div>
          <small style={{ color: "#64748b" }}>
            {comparison.qrOrdersCount || 0} QR vs. {comparison.salonOrdersCount || 0} tomados por moza
          </small>
        </div>

        <div className="panel" style={{ padding: "16px", borderLeft: "4px solid #0ea5e9" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#0369a1", fontSize: "12px", fontWeight: 800, textTransform: "uppercase" }}>
            <BarChart3 size={15} /> Ticket Promedio QR
          </div>
          <div style={{ fontSize: "24px", fontWeight: 800, color: "#0c4a6e", margin: "6px 0 4px" }}>
            {money(comparison.qrAvgTicket || 0)}
          </div>
          <small style={{ color: ticketDiff > 0 ? "#15803d" : "#64748b", fontWeight: ticketDiff > 0 ? 700 : 400 }}>
            Salón (moza): {money(comparison.salonAvgTicket || 0)}
            {ticketDiffPct !== null && comparison.qrOrdersCount > 0
              ? ` (${ticketDiff >= 0 ? "+" : ""}${ticketDiffPct}%)`
              : ""}
          </small>
        </div>
      </div>

      {/* Embudo de Conversión + Comparativa QR vs Mozas */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
          gap: "16px",
        }}
      >
        <section className="panel" style={{ padding: "18px" }}>
          <h3 style={{ margin: "0 0 4px", fontSize: "16px", color: "#2b1b10" }}>
            🎯 Embudo de uso de la Carta QR
          </h3>
          <p style={{ margin: "0 0 14px", fontSize: "13px", color: "#70645d" }}>
            Recorrido desde que escanean el código de la mesa hasta que envían el pedido.
          </p>

          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            {funnelSteps.map((step) => (
              <div
                key={step.label}
                style={{
                  background: step.bg,
                  border: `1px solid ${step.color}33`,
                  borderRadius: "10px",
                  padding: "10px 12px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "8px" }}>
                  <strong style={{ fontSize: "13.5px", color: "#1e293b" }}>{step.label}</strong>
                  <strong style={{ fontSize: "18px", color: step.color }}>{step.value}</strong>
                </div>
                <div
                  style={{
                    height: "7px",
                    background: "rgba(0,0,0,0.07)",
                    borderRadius: "999px",
                    overflow: "hidden",
                    margin: "7px 0 5px",
                  }}
                >
                  <div
                    style={{
                      width: `${Math.max(step.value > 0 ? 4 : 0, step.pct)}%`,
                      height: "100%",
                      background: step.color,
                      borderRadius: "999px",
                      transition: "width 0.3s ease",
                    }}
                  />
                </div>
                <small style={{ color: "#475569", fontSize: "12px" }}>{step.sub}</small>
              </div>
            ))}
          </div>
        </section>

        {/* Comparativa de Canales y Sectores */}
        <section className="panel" style={{ padding: "18px", display: "flex", flexDirection: "column", gap: "16px" }}>
          <div>
            <h3 style={{ margin: "0 0 4px", fontSize: "16px", color: "#2b1b10" }}>
              ⚖️ Pedidos en Mesa: QR vs. Moza
            </h3>
            <p style={{ margin: "0 0 12px", fontSize: "13px", color: "#70645d" }}>
              Facturación y volumen generado desde la carta QR frente a pedidos cargados por personal.
            </p>

            {/* Barra de proporción QR vs Salón */}
            <div style={{ marginBottom: "12px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12.5px", fontWeight: 700, marginBottom: "4px" }}>
                <span style={{ color: "#6d28d9" }}>📱 QR: {comparison.qrAdoptionPct || 0}% ({comparison.qrOrdersCount || 0})</span>
                <span style={{ color: "#78583e" }}>📝 Mozas: {comparison.totalTableOrders > 0 ? (100 - (comparison.qrAdoptionPct || 0)).toFixed(1) : 0}% ({comparison.salonOrdersCount || 0})</span>
              </div>
              <div style={{ height: "12px", borderRadius: "999px", background: "#e6dac8", overflow: "hidden", display: "flex" }}>
                <div style={{ width: `${comparison.qrAdoptionPct || 0}%`, background: "#7c3aed", height: "100%" }} />
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <div style={{ background: "#f5f3ff", border: "1px solid #ddd6fe", borderRadius: "10px", padding: "10px 12px" }}>
                <small style={{ color: "#5b21b6", fontWeight: 700 }}>Facturado por QR</small>
                <div style={{ fontSize: "18px", fontWeight: 800, color: "#3b0764", marginTop: "2px" }}>
                  {money(comparison.qrRevenue || 0)}
                </div>
                <small style={{ color: "#6d28d9" }}>Prom: {money(comparison.qrAvgTicket || 0)} / pedido</small>
              </div>
              <div style={{ background: "#faf6f0", border: "1px solid #e6dac8", borderRadius: "10px", padding: "10px 12px" }}>
                <small style={{ color: "#5a3a22", fontWeight: 700 }}>Facturado en Salón (Mozas)</small>
                <div style={{ fontSize: "18px", fontWeight: 800, color: "#2b1b10", marginTop: "2px" }}>
                  {money(comparison.salonRevenue || 0)}
                </div>
                <small style={{ color: "#78583e" }}>Prom: {money(comparison.salonAvgTicket || 0)} / pedido</small>
              </div>
            </div>
            {comparison.counterOrdersCount > 0 && (
              <small style={{ display: "block", marginTop: "8px", color: "#64748b" }}>
                * Mostrador (sin mesa): {comparison.counterOrdersCount} compras ({money(comparison.counterRevenue || 0)}), excluidas del % de adopción en mesas.
              </small>
            )}
          </div>

          <div style={{ borderTop: "1px solid #ede4d7", paddingTop: "14px" }}>
            <h4 style={{ margin: "0 0 10px", fontSize: "14.5px", color: "#2b1b10", display: "flex", alignItems: "center", gap: "6px" }}>
              <MapPin size={15} color="#b45309" /> Uso del QR por Sector
            </h4>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              {sectors.map((sec) => {
                const pctScan = totalSectorScans > 0 ? Math.round((sec.scans / totalSectorScans) * 100) : 0;
                const pctQr = totalSectorQrOrders > 0 ? Math.round((sec.qrOrders / totalSectorQrOrders) * 100) : 0;
                return (
                  <div
                    key={sec.sector}
                    style={{
                      background: sec.sector === "afuera" ? "#fffbeb" : "#f8fafc",
                      border: sec.sector === "afuera" ? "1px solid #fde68a" : "1px solid #e2e8f0",
                      borderRadius: "10px",
                      padding: "10px 12px",
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: "13.5px", color: "#2b1b10" }}>
                      {sec.sector === "afuera" ? "☀️ " : "🏠 "}
                      {sec.label}
                    </div>
                    <div style={{ fontSize: "13px", color: "#475569", marginTop: "6px", display: "grid", gap: "2px" }}>
                      <span>Escaneos: <strong>{sec.scans}</strong> {totalSectorScans > 0 ? `(${pctScan}%)` : ""}</span>
                      <span>Pedidos QR: <strong style={{ color: "#15803d" }}>{sec.qrOrders}</strong> {totalSectorQrOrders > 0 ? `(${pctQr}%)` : ""}</span>
                      <span>Pedidos Moza: <strong>{sec.salonOrders}</strong></span>
                      <span>Llamados: <strong>{sec.calls}</strong></span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* Turnos / Franjas horarias + Categorías más miradas */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
          gap: "16px",
        }}
      >
        <section className="panel" style={{ padding: "18px" }}>
          <h3 style={{ margin: "0 0 4px", fontSize: "16px", color: "#2b1b10", display: "flex", alignItems: "center", gap: "6px" }}>
            <Clock size={17} color="#b45309" /> Uso por Turno / Franja Horaria
          </h3>
          <p style={{ margin: "0 0 12px", fontSize: "13px", color: "#70645d" }}>
            Te permite detectar en qué turno se escanea más o en cuál conviene incentivar a las mozas.
          </p>
          <div className="sales-table-scroll">
            <table className="sales-table">
              <thead>
                <tr>
                  <th>Turno</th>
                  <th style={{ textAlign: "right" }}>Escaneos</th>
                  <th style={{ textAlign: "right" }}>Pedidos QR</th>
                  <th style={{ textAlign: "right" }}>Moza</th>
                  <th style={{ textAlign: "right" }}>% QR</th>
                </tr>
              </thead>
              <tbody>
                {shifts.map((sh) => {
                  const tot = (sh.qrOrders || 0) + (sh.salonOrders || 0);
                  const pct = tot > 0 ? Math.round((sh.qrOrders / tot) * 100) : 0;
                  return (
                    <tr key={sh.name}>
                      <td><strong>{sh.name}</strong></td>
                      <td style={{ textAlign: "right", fontWeight: 700, color: "#4f46e5" }}>{sh.scans}</td>
                      <td style={{ textAlign: "right", fontWeight: 700, color: "#15803d" }}>{sh.qrOrders}</td>
                      <td style={{ textAlign: "right" }}>{sh.salonOrders}</td>
                      <td style={{ textAlign: "right", fontWeight: 700 }}>{tot > 0 ? `${pct}%` : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel" style={{ padding: "18px" }}>
          <h3 style={{ margin: "0 0 4px", fontSize: "16px", color: "#2b1b10", display: "flex", alignItems: "center", gap: "6px" }}>
            <Layers size={17} color="#6366f1" /> Categorías más miradas en el QR
          </h3>
          <p style={{ margin: "0 0 12px", fontSize: "13px", color: "#70645d" }}>
            Qué secciones de la carta abren los clientes al escanear (ideal para mejorar fotos y promos).
          </p>
          {topCategories.length === 0 ? (
            <p style={{ color: "#64748b", fontSize: "13.5px", padding: "12px 0" }}>
              Todavía no se registraron aperturas de categorías en este período. Aparecerán automáticamente a medida que los clientes naveguen la carta QR.
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {topCategories.map((c) => {
                const widthPct = Math.max(6, Math.round((c.views / maxCategoryViews) * 100));
                return (
                  <div key={c.name}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13.5px", marginBottom: "3px" }}>
                      <strong>{c.name}</strong>
                      <span style={{ color: "#4f46e5", fontWeight: 700 }}>
                        {c.views} visita{c.views === 1 ? "" : "s"}
                      </span>
                    </div>
                    <div style={{ height: "8px", background: "#f1f5f9", borderRadius: "999px", overflow: "hidden" }}>
                      <div style={{ width: `${widthPct}%`, height: "100%", background: "#6366f1", borderRadius: "999px" }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Ranking de Mesas + Evolución Diaria */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
          gap: "16px",
        }}
      >
        <section className="panel" style={{ padding: "18px" }}>
          <h3 style={{ margin: "0 0 4px", fontSize: "16px", color: "#2b1b10" }}>
            🪑 Mesas con mayor actividad QR
          </h3>
          <p style={{ margin: "0 0 12px", fontSize: "13px", color: "#70645d" }}>
            Detectá si en alguna mesa falta cartelería o si ciertos sectores usan más la carta digital.
          </p>
          {topTables.length === 0 ? (
            <p style={{ color: "#64748b", fontSize: "13.5px" }}>Sin actividad en mesas en este período.</p>
          ) : (
            <div className="sales-table-scroll">
              <table className="sales-table">
                <thead>
                  <tr>
                    <th>Mesa</th>
                    <th style={{ textAlign: "right" }}>Escaneos</th>
                    <th style={{ textAlign: "right" }}>Pedidos QR</th>
                    <th style={{ textAlign: "right" }}>Moza</th>
                    <th style={{ textAlign: "right" }}>Llamados</th>
                  </tr>
                </thead>
                <tbody>
                  {topTables.map((t) => (
                    <tr key={t.table}>
                      <td>
                        <strong>{t.name}</strong>
                      </td>
                      <td style={{ textAlign: "right", fontWeight: 700, color: "#4f46e5" }}>{t.scans}</td>
                      <td style={{ textAlign: "right", fontWeight: 700, color: "#15803d" }}>{t.qrOrders}</td>
                      <td style={{ textAlign: "right" }}>{t.salonOrders}</td>
                      <td style={{ textAlign: "right" }}>{t.calls}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="panel" style={{ padding: "18px" }}>
          <h3 style={{ margin: "0 0 4px", fontSize: "16px", color: "#2b1b10" }}>
            📅 Evolución día por día
          </h3>
          <p style={{ margin: "0 0 12px", fontSize: "13px", color: "#70645d" }}>
            Seguí cómo crece el uso del QR a medida que sumás publicidad e incentivos.
          </p>
          <div className="sales-table-scroll" style={{ maxHeight: "340px", overflowY: "auto" }}>
            <table className="sales-table">
              <thead>
                <tr>
                  <th>Jornada</th>
                  <th style={{ textAlign: "right" }}>Escaneos</th>
                  <th style={{ textAlign: "right" }}>QR</th>
                  <th style={{ textAlign: "right" }}>Moza</th>
                  <th style={{ textAlign: "right" }}>% QR</th>
                </tr>
              </thead>
              <tbody>
                {[...daily].reverse().map((d) => {
                  const tot = (d.qrOrders || 0) + (d.salonOrders || 0);
                  const pct = tot > 0 ? Math.round((d.qrOrders / tot) * 100) : 0;
                  return (
                    <tr key={d.day}>
                      <td><strong>{formatDay(d.day)}</strong></td>
                      <td style={{ textAlign: "right", fontWeight: 700, color: "#4f46e5" }}>{d.scans}</td>
                      <td style={{ textAlign: "right", fontWeight: 700, color: "#15803d" }}>{d.qrOrders}</td>
                      <td style={{ textAlign: "right" }}>{d.salonOrders}</td>
                      <td style={{ textAlign: "right", fontWeight: 700 }}>{tot > 0 ? `${pct}%` : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
