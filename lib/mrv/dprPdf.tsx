import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { HYDRO_FORMULA_VERSION } from "../hydro/recharge";

export interface DprPlanExportData {
  planId: string;
  planName: string;
  districtName: string;
  state: string;
  budgetInr: number;
  totalCostInr: number;
  expectedRechargeM3Yr: number;
  weightedCostPerM3Inr: number;
  algorithmVersion: string;
  createdAt: string;
  items: Array<{
    rank: number;
    name: string;
    type: string;
    lat: number;
    lng: number;
    areaM2: number;
    costInr: number;
    rechargeM3Yr: number;
    score: number;
  }>;
  assumptions: Array<{ key: string; valueNumeric: number; unit: string; sourceNote: string }>;
  rates: Array<{ code: string; label: string; rateInr: number; unit: string; sourceCitation: string }>;
}

const styles = StyleSheet.create({
  page: { padding: 32, backgroundColor: "#FFFFFF", color: "#1E2F2A", fontSize: 9 },
  titleBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: 2,
    borderBottomColor: "#294C40",
    paddingBottom: 10,
    marginBottom: 14,
  },
  emblem: { width: 28, height: 28 },
  title: { fontSize: 15, fontWeight: 700, color: "#294C40" },
  sub: { fontSize: 9, color: "#5B9E9E", marginTop: 2 },
  kpiGrid: { flexDirection: "row", gap: 8, marginBottom: 14 },
  kpiBox: {
    flex: 1,
    padding: 8,
    backgroundColor: "#F1F5F9",
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  kpiLabel: { fontSize: 7, color: "#475569", textTransform: "uppercase" },
  kpiVal: { fontSize: 11, fontWeight: 700, color: "#04151B", marginTop: 2 },
  sectionHead: {
    fontSize: 10,
    fontWeight: 700,
    color: "#0E4A5C",
    marginTop: 10,
    marginBottom: 5,
    textTransform: "uppercase",
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    paddingVertical: 4,
  },
  tableHead: { backgroundColor: "#0E4A5C", color: "#FFFFFF", fontWeight: 700 },
  cRank: { width: "7%", paddingHorizontal: 3 },
  cName: { width: "28%", paddingHorizontal: 3 },
  cType: { width: "12%", paddingHorizontal: 3 },
  cCoords: { width: "19%", paddingHorizontal: 3 },
  cCost: { width: "13%", paddingHorizontal: 3, textAlign: "right" },
  cRec: { width: "13%", paddingHorizontal: 3, textAlign: "right" },
  cScore: { width: "8%", paddingHorizontal: 3, textAlign: "right" },
  noteRow: { fontSize: 8, color: "#334155", marginBottom: 3 },
});

export async function renderDprPlanPdfBuffer(data: DprPlanExportData): Promise<Buffer> {
  const iconPath = path.resolve(process.cwd(), "public/icon-192x192.png");
  const hasBrandIcon = fs.existsSync(iconPath);

  const doc = React.createElement(
    Document,
    null,
    React.createElement(
      Page,
      { size: "A4", style: styles.page },
      React.createElement(
        View,
        { style: styles.titleBar },
        hasBrandIcon ? React.createElement(Image, { src: iconPath, style: styles.emblem }) : null,
        React.createElement(
          View,
          null,
          React.createElement(
            Text,
            { style: styles.title },
            `JALDRISHTI // DETAILED PROJECT REPORT (DPR) — ${data.planName}`
          )
        ),
        React.createElement(
          Text,
          { style: styles.sub },
          `${data.districtName}, ${data.state} | Formula ${HYDRO_FORMULA_VERSION} | Optimizer ${data.algorithmVersion} | Generated ${data.createdAt}`
        )
      ),
      React.createElement(
        View,
        { style: styles.kpiGrid },
        React.createElement(
          View,
          { style: styles.kpiBox },
          React.createElement(Text, { style: styles.kpiLabel }, "Budget Cap"),
          React.createElement(
            Text,
            { style: styles.kpiVal },
            `INR ${data.budgetInr.toLocaleString("en-IN")}`
          )
        ),
        React.createElement(
          View,
          { style: styles.kpiBox },
          React.createElement(Text, { style: styles.kpiLabel }, "Allocated Cost"),
          React.createElement(
            Text,
            { style: styles.kpiVal },
            `INR ${data.totalCostInr.toLocaleString("en-IN")}`
          )
        ),
        React.createElement(
          View,
          { style: styles.kpiBox },
          React.createElement(Text, { style: styles.kpiLabel }, "Expected Recharge"),
          React.createElement(
            Text,
            { style: styles.kpiVal },
            `${Math.round(data.expectedRechargeM3Yr).toLocaleString("en-IN")} m3/yr`
          )
        ),
        React.createElement(
          View,
          { style: styles.kpiBox },
          React.createElement(Text, { style: styles.kpiLabel }, "Weighted Cost / m3"),
          React.createElement(
            Text,
            { style: styles.kpiVal },
            `INR ${data.weightedCostPerM3Inr.toFixed(2)}`
          )
        )
      ),
      React.createElement(Text, { style: styles.sectionHead }, "1. Selected Restoration Portfolio"),
      React.createElement(
        View,
        { style: [styles.tableRow, styles.tableHead] },
        React.createElement(Text, { style: styles.cRank }, "#"),
        React.createElement(Text, { style: styles.cName }, "Structure"),
        React.createElement(Text, { style: styles.cType }, "Type"),
        React.createElement(Text, { style: styles.cCoords }, "Lat, Lng"),
        React.createElement(Text, { style: styles.cCost }, "Cost (INR)"),
        React.createElement(Text, { style: styles.cRec }, "Recharge m3/yr"),
        React.createElement(Text, { style: styles.cScore }, "Score")
      ),
      ...data.items.map((item) =>
        React.createElement(
          View,
          { key: String(item.rank), style: styles.tableRow },
          React.createElement(Text, { style: styles.cRank }, String(item.rank)),
          React.createElement(Text, { style: styles.cName }, item.name),
          React.createElement(Text, { style: styles.cType }, item.type),
          React.createElement(
            Text,
            { style: styles.cCoords },
            `${item.lat.toFixed(4)}, ${item.lng.toFixed(4)}`
          ),
          React.createElement(
            Text,
            { style: styles.cCost },
            item.costInr.toLocaleString("en-IN")
          ),
          React.createElement(
            Text,
            { style: styles.cRec },
            Math.round(item.rechargeM3Yr).toLocaleString("en-IN")
          ),
          React.createElement(Text, { style: styles.cScore }, item.score.toFixed(1))
        )
      ),
      React.createElement(
        Text,
        { style: styles.sectionHead },
        "2. Cited Unit Rates & Planning Assumptions"
      ),
      ...data.rates.map((r) =>
        React.createElement(
          Text,
          { key: r.code, style: styles.noteRow },
          `${r.code}: INR ${r.rateInr.toLocaleString("en-IN")} (${r.unit}) — ${r.sourceCitation}`
        )
      ),
      ...data.assumptions.map((a) =>
        React.createElement(
          Text,
          { key: a.key, style: styles.noteRow },
          `${a.key}: ${a.valueNumeric} ${a.unit} — ${a.sourceNote}`
        )
      ),
      React.createElement(
        Text,
        { style: styles.sectionHead },
        "3. Data Sources & Provenance"
      ),
      React.createElement(
        Text,
        { style: styles.noteRow },
        "Structures: OpenStreetMap Overpass API | Boundaries: Nominatim | Precipitation: NASA POWER PRECTOTCORR | Soil: ISRIC SoilGrids v2 | Terrain & D8 Catchment: AWS Elevation Tiles (Terrarium) | Remote Sensing: Sentinel-2 L2A COGs (Element84 Earth Search STAC)."
      )
    )
  );

  return renderToBuffer(doc);
}
