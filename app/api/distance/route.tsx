import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const origin = searchParams.get("origin");
  const destination = searchParams.get("destination");
  const stopover = searchParams.get("stopover"); // Node ya katikati kuifosi ruti

  if (!origin || !destination) {
    return NextResponse.json(
      { error: "Miji ya mwanzo na mwisho inahitajika" },
      { status: 400 },
    );
  }

  const apiKey = process.env.GOOGLE_MAPS_API_KEY;

  if (!apiKey) {
    return NextResponse.json(
      { error: "Google API Key haijapatikana kwenye server" },
      { status: 500 },
    );
  }

  try {
    // Tofauti na mwanzo, hapa tunatumia Directions API ili kuweka waypoints (stopover)
    let url = `https://maps.googleapis.com/maps/api/directions/json?origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}`;

    // Kama mtumiaji ameweka stopover, tuna-fosi Google ipite hapo njiani
    if (stopover && stopover.trim() !== "") {
      url += `&waypoints=${encodeURIComponent(stopover)}`;
    }

    url += `&key=${apiKey}`;

    const response = await fetch(url);
    const data = await response.json();

    if (data.status !== "OK" || !data.routes || data.routes.length === 0) {
      return NextResponse.json(
        { error: "Imeshindikana kupata ruti kutoka Google Maps" },
        { status: 404 },
      );
    }

    // Google Directions inarudisha "legs". Kama kuna stopover, kutakuwa na legs mbili (Mwanzo -> Katikati, na Katikati -> Mwisho)
    // Ndio maana tunajumlisha umbali wa legs zote zilizopo kwenye hiyo ruti
    const routeLegs = data.routes[0].legs;
    const totalDistanceInMeters = routeLegs.reduce(
      (sum: number, leg: any) => sum + leg.distance.value,
      0,
    );
    const distanceInKm = Math.round(totalDistanceInMeters / 1000);

    return NextResponse.json({ distance_km: distanceInKm });
  } catch (error) {
    return NextResponse.json(
      { error: "Itifaki ya Google imefeli" },
      { status: 500 },
    );
  }
}
