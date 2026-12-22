import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import QRCode from "qrcode";
import React from "react";
import { computeCanonicalSha256 } from "./hash";

export interface MrvEvidencePayload {
  certificateNo: string;
  waterBodyId: string;
  waterBodyName: string;
  districtName: string;
  state: string;
  type: string;
  geometrySha256: string;
  formulaVersion: string;
  baselineScene: {
    sceneId: string;
    acquiredAt: string;
    cloudCoverPct: number;
    ndwiMean: number;
    ndviMean: number;
    waterSpreadM2: number;
    sampleCount: number;
    assetsJson: Record<string, unknown>;
  };
  currentScene: {
    sceneId: string;
    acquiredAt: string;
    cloudCoverPct: number;
    ndwiMean: number;
    ndviMean: number;
    waterSpreadM2: number;
    sampleCount: number;
    assetsJson: Record<string, unknown>;
  };
  deltas: {
    deltaNdwi: number;
    deltaNdvi: number;
    deltaWaterSpreadM2: number;
    estimatedRechargeDeltaM3Yr: number;
  };
  issuedByUserId: string;
  issuedAt: string;
}

const styles = StyleSheet.create({
  page: { padding: 36, backgroundColor: "#F5F8F2", color: "#1E2F2A", fontSize: 10 },
  header: {
    borderBottomWidth: 2,
    borderBottomColor: "#294C40",
    paddingBottom: 12,
    marginBottom: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  emblem: { width: 28, height: 28 },
  brand: { fontSize: 17, fontWeight: 700, color: "#294C40", letterSpacing: 1.5 },
  subtitle: { fontSize: 9, color: "#5B9E9E", marginTop: 2 },
  certNo: { fontSize: 10, fontWeight: 700, color: "#294C40" },
  section: { marginBottom: 14 },
  sectionTitle: {
    fontSize: 11,
    fontWeight: 700,
    color: "#0E4A5C",
    marginBottom: 6,
    textTransform: "uppercase",
  },
  row: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#CBD5E1",
    paddingVertical: 5,
  },
  cellLabel: { width: "42%", fontWeight: 600, color: "#334155" },
  cellVal: { width: "58%", color: "#082F49" },
  hashBox: {
    backgroundColor: "#04151B",
    color: "#A3E635",
    padding: 10,
    borderRadius: 6,
    fontSize: 8,
    marginTop: 6,
  },
  qrRow: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 8 },
  qr: { width: 76, height: 76 },
});

export async function generateMrvCertificatePdf(params: {
  payload: MrvEvidencePayload;
  verificationUrl: string;
}): Promise<{ sha256: string; pdfPath: string; buffer: Buffer }> {
  const { payload, verificationUrl } = params;
  const sha256 = computeCanonicalSha256(payload);
  const qrDataUrl = await QRCode.toDataURL(verificationUrl, { margin: 1, width: 160 });
  const iconPath = path.resolve(process.cwd(), "public/icon-192x192.png");
  const hasBrandIcon = existsSync(iconPath);

  const doc = React.createElement(
    Document,
    null,
    React.createElement(
      Page,
      { size: "A4", style: styles.page },
      React.createElement(
        View,
        { style: styles.header },
        React.createElement(
          View,
          { style: styles.brandRow },
          hasBrandIcon ? React.createElement(Image, { src: iconPath, style: styles.emblem }) : null,
          React.createElement(
            View,
            null,
            React.createElement(Text, { style: styles.brand }, "JALDRISHTI // MRV CERTIFICATE"),
            React.createElement(
              Text,
              { style: styles.subtitle },
              "HYDRO-MRV INDIA · Sentinel-2 L2A Satellite Verification"
            )
          )
        ),
        React.createElement(Text, { style: styles.certNo }, payload.certificateNo)
      ),
      React.createElement(
        View,
        { style: styles.section },
        React.createElement(Text, { style: styles.sectionTitle }, "1. Verified Structure & Location"),
        React.createElement(
          View,
          { style: styles.row },
          React.createElement(Text, { style: styles.cellLabel }, "Structure Name / Type"),
          React.createElement(
            Text,
            { style: styles.cellVal },
            `${payload.waterBodyName} (${payload.type})`
          )
        ),
        React.createElement(
          View,
          { style: styles.row },
          React.createElement(Text, { style: styles.cellLabel }, "District / State"),
          React.createElement(
            Text,
            { style: styles.cellVal },
            `${payload.districtName}, ${payload.state}`
          )
        ),
        React.createElement(
          View,
          { style: styles.row },
          React.createElement(Text, { style: styles.cellLabel }, "Geometry SHA-256"),
          React.createElement(Text, { style: styles.cellVal }, payload.geometrySha256)
        ),
        React.createElement(
          View,
          { style: styles.row },
          React.createElement(Text, { style: styles.cellLabel }, "Formula Version"),
          React.createElement(Text, { style: styles.cellVal }, payload.formulaVersion)
        )
      ),
      React.createElement(
        View,
        { style: styles.section },
        React.createElement(Text, { style: styles.sectionTitle }, "2. Sentinel-2 L2A Before / After Evidence"),
        React.createElement(
          View,
          { style: styles.row },
          React.createElement(Text, { style: styles.cellLabel }, "Baseline Scene"),
          React.createElement(
            Text,
            { style: styles.cellVal },
            `${payload.baselineScene.sceneId} (${payload.baselineScene.acquiredAt.slice(0, 10)}, cloud ${payload.baselineScene.cloudCoverPct.toFixed(1)}%, NDWI ${payload.baselineScene.ndwiMean.toFixed(4)}, spread ${payload.baselineScene.waterSpreadM2.toFixed(1)} m2)`
          )
        ),
        React.createElement(
          View,
          { style: styles.row },
          React.createElement(Text, { style: styles.cellLabel }, "Current Scene"),
          React.createElement(
            Text,
            { style: styles.cellVal },
            `${payload.currentScene.sceneId} (${payload.currentScene.acquiredAt.slice(0, 10)}, cloud ${payload.currentScene.cloudCoverPct.toFixed(1)}%, NDWI ${payload.currentScene.ndwiMean.toFixed(4)}, spread ${payload.currentScene.waterSpreadM2.toFixed(1)} m2)`
          )
        ),
        React.createElement(
          View,
          { style: styles.row },
          React.createElement(Text, { style: styles.cellLabel }, "Observed Deltas"),
          React.createElement(
            Text,
            { style: styles.cellVal },
            `ΔNDWI ${payload.deltas.deltaNdwi >= 0 ? "+" : ""}${payload.deltas.deltaNdwi.toFixed(4)} | ΔNDVI ${payload.deltas.deltaNdvi >= 0 ? "+" : ""}${payload.deltas.deltaNdvi.toFixed(4)} | ΔSpread ${payload.deltas.deltaWaterSpreadM2 >= 0 ? "+" : ""}${payload.deltas.deltaWaterSpreadM2.toFixed(1)} m2 | Est. ΔRecharge ${payload.deltas.estimatedRechargeDeltaM3Yr.toFixed(1)} m3/yr`
          )
        )
      ),
      React.createElement(
        View,
        { style: styles.section },
        React.createElement(Text, { style: styles.sectionTitle }, "3. Cryptographic Integrity & Public Verification"),
        React.createElement(
          View,
          { style: styles.qrRow },
          React.createElement(Image, { src: qrDataUrl, style: styles.qr }),
          React.createElement(
            View,
            { style: { flex: 1 } },
            React.createElement(Text, null, `Issued At (UTC): ${payload.issuedAt}`),
            React.createElement(Text, null, `Verify URL: ${verificationUrl}`),
            React.createElement(Text, { style: styles.hashBox }, `SHA-256: ${sha256}`)
          )
        )
      )
    )
  );

  const buffer = await renderToBuffer(doc);
  const dir = path.resolve(process.cwd(), process.env.CERTIFICATES_DIR ?? "./storage/certificates");
  await fs.mkdir(dir, { recursive: true });
  const safeName = payload.certificateNo.replace(/[^a-zA-Z0-9_-]/g, "_");
  const fullPath = path.join(dir, `${safeName}.pdf`);
  await fs.writeFile(fullPath, buffer);

  return {
    sha256,
    pdfPath: `storage/certificates/${safeName}.pdf`,
    buffer,
  };
}
