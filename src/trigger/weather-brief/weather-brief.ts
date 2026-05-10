import { schedules } from "@trigger.dev/sdk";
import nodemailer from "nodemailer";

const WMO_CONDITIONS: Record<number, string> = {
  0: "Clear",
  1: "Mostly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Foggy",
  48: "Foggy",
  51: "Light drizzle",
  53: "Drizzle",
  55: "Heavy drizzle",
  61: "Light rain",
  63: "Rain",
  65: "Heavy rain",
  71: "Light snow",
  73: "Snow",
  75: "Heavy snow",
  80: "Showers",
  81: "Showers",
  82: "Heavy showers",
  95: "Thunderstorm",
  96: "Thunderstorm",
  99: "Thunderstorm",
};

function getCondition(code: number): string {
  if (WMO_CONDITIONS[code]) return WMO_CONDITIONS[code];
  if (code >= 45 && code <= 48) return "Foggy";
  if (code >= 51 && code <= 57) return "Drizzle";
  if (code >= 61 && code <= 67) return "Rainy";
  if (code >= 71 && code <= 77) return "Snowy";
  if (code >= 80 && code <= 82) return "Showers";
  if (code >= 95) return "Thunderstorm";
  return "Cloudy";
}

export const weatherBrief = schedules.task({
  id: "weather-brief",
  cron: "0 12 * * *", // noon UTC = 7am EST / 8am EDT

  run: async () => {
    const gmailUser = process.env.GMAIL_USER;
    const gmailAppPassword = process.env.GMAIL_APP_PASSWORD;

    if (!gmailUser) throw new Error("GMAIL_USER is not set");
    if (!gmailAppPassword) throw new Error("GMAIL_APP_PASSWORD is not set");

    // Fetch Akron OH weather — current conditions + today's forecast
    const weatherRes = await fetch(
      "https://api.open-meteo.com/v1/forecast" +
        "?latitude=41.0534&longitude=-81.5185" +
        "&current=temperature_2m,apparent_temperature,wind_speed_10m,weather_code" +
        "&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum" +
        "&temperature_unit=fahrenheit&wind_speed_unit=mph" +
        "&timezone=America%2FNew_York&forecast_days=1"
    );

    if (!weatherRes.ok) {
      throw new Error(`Open-Meteo error: ${weatherRes.status} ${weatherRes.statusText}`);
    }

    const weather = await weatherRes.json();
    const { current, daily } = weather;

    const temp = Math.round(current.temperature_2m);
    const feelsLike = Math.round(current.apparent_temperature);
    const wind = Math.round(current.wind_speed_10m);
    const condition = getCondition(current.weather_code);
    const high = Math.round(daily.temperature_2m_max[0]);
    const low = Math.round(daily.temperature_2m_min[0]);
    const precipPct = daily.precipitation_probability_max[0];
    const precipIn = Number(daily.precipitation_sum[0]).toFixed(2);

    const message =
      `Akron: ${temp}F (feels ${feelsLike}F), ${condition}. ` +
      `High ${high}F / Low ${low}F. Rain ${precipPct}% (${precipIn}in). Wind ${wind}mph.`;

    console.log("Sending email:", message);

    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 587,
      auth: { user: gmailUser, pass: gmailAppPassword },
    });

    await transporter.sendMail({
      from: gmailUser,
      to: gmailUser,
      subject: "☀️ Akron Weather Brief",
      text: message,
    });

    console.log("Email sent.");
    return { message };
  },
});
