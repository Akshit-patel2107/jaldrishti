import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const googleMapsApiKey =
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || "";
  const cesiumIonToken =
    process.env.NEXT_PUBLIC_CESIUM_ION_TOKEN || process.env.CESIUM_ION_TOKEN || "";
  const cartoApiKey =
    process.env.NEXT_PUBLIC_CARTO_API_KEY || process.env.CARTO_API_KEY || "";
  const hasGeeCredentials = Boolean(process.env.GEE_SERVICE_ACCOUNT_KEY?.trim());

  return NextResponse.json({
    hasGoogleMapsKey: Boolean(googleMapsApiKey.trim()),
    googleMapsApiKey: googleMapsApiKey.trim() || null,
    hasCesiumIonToken: Boolean(cesiumIonToken.trim()),
    cesiumIonToken: cesiumIonToken.trim() || null,
    hasCartoKey: Boolean(cartoApiKey.trim()),
    cartoApiKey: cartoApiKey.trim() || null,
    hasGeeCredentials,
    fallbackMode: !googleMapsApiKey.trim() || !cesiumIonToken.trim(),
    pilotCenter: {
      district: "Madurai",
      state: "Tamil Nadu",
      lat: 9.9252,
      lng: 78.1198,
    },
  });
}
