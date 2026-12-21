// Registra la orden «Guardar en Sooosh» (menú de mensaje, app de usuario) en Discord. Se corre UNA vez (y al cambiarla):
//   node --env-file=.env.local scripts/discord-register.mjs
// Necesita en .env.local: DISCORD_APP_ID y DISCORD_BOT_TOKEN (el token es un secreto: nunca en el repositorio ni en el chat).
const app = process.env.DISCORD_APP_ID
const token = process.env.DISCORD_BOT_TOKEN
if (!app || !token) {
  console.error("Faltan DISCORD_APP_ID y/o DISCORD_BOT_TOKEN en .env.local.")
  process.exit(2)
}
const command = {
  name: "Guardar en Sooosh",
  type: 3, // orden del menú de un mensaje
  integration_types: [1], // instalada en la cuenta de la persona (no hace falta ser administrador de ningún servidor)
  contexts: [0, 1, 2], // servidores, mensajes directos con el bot y chats privados
}
const res = await fetch(`https://discord.com/api/v10/applications/${app}/commands`, { method: "PUT", headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json" }, body: JSON.stringify([command]) })
console.log(res.status, res.ok ? "Orden registrada." : (await res.text()).slice(0, 400))
process.exit(res.ok ? 0 : 1)
