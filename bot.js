const { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes, EmbedBuilder } = require("discord.js");
const Database = require("better-sqlite3");
const path = require("path");

// === DATABASE ===
const db = new Database(path.join(__dirname, "accounts.db"));
db.exec(`
  CREATE TABLE IF NOT EXISTS accounts (
    email TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    password TEXT NOT NULL,
    discordId TEXT,
    createdAt TEXT DEFAULT (datetime('now'))
  )
`);

function saveAccount(email, username, password, discordId) {
  const stmt = db.prepare("INSERT OR REPLACE INTO accounts (email, username, password, discordId) VALUES (?, ?, ?, ?)");
  stmt.run(email, username, password, discordId);
}

function genPass() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$";
  let p = "";
  for (let i = 0; i < 10; i++) p += chars[Math.floor(Math.random() * chars.length)];
  return p;
}

// === DISCORD CLIENT ===
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMembers
  ],
  partials: ["CHANNEL"]
});

// === MEMBER COUNT ===
async function updateMemberCount(guild) {
  const channel = guild.channels.cache.get(process.env.MEMBER_COUNT_CHANNEL_ID);
  if (!channel) return;
  await channel.setName(`All Members: ${guild.memberCount}`).catch(() => {});
}

// === READY ===
client.once("ready", async () => {
  console.log("✅ Project LIGHT Bot online: " + client.user.tag);
  
  const cmds = [
    new SlashCommandBuilder()
      .setName("create")
      .setDescription("Create a Project LIGHT account")
      .addStringOption(o => o.setName("username").setDescription("Your username").setRequired(true))
      .toJSON()
  ];
  
  const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);
  await rest.put(Routes.applicationCommands(client.user.id), { body: cmds });
  console.log("✅ /create command registered");

  for (const guild of client.guilds.cache.values()) {
    await updateMemberCount(guild);
  }
});

client.on("guildMemberAdd", async member => await updateMemberCount(member.guild));
client.on("guildMemberRemove", async member => await updateMemberCount(member.guild));

// === VOICE LOG ===
client.on("voiceStateUpdate", (oldState, newState) => {
  const logChannel = client.channels.cache.get(process.env.LOG_CHANNEL_ID);
  if (!logChannel) return;
  if (!oldState.channel && newState.channel)
    logChannel.send(`🔊 ${newState.member.user.tag} joined **${newState.channel.name}**`);
  if (oldState.channel && !newState.channel)
    logChannel.send(`🔇 ${oldState.member.user.tag} left **${oldState.channel.name}**`);
});

// === /create COMMAND ===
client.on("interactionCreate", async interaction => {
  if (!interaction.isCommand()) return;
  if (interaction.commandName !== "create") return;

  await interaction.reply({ content: "Creating your Project LIGHT account...", ephemeral: true });

  const username = interaction.options.getString("username");
  const email = username.toLowerCase().replace(/[^a-z0-9]/g, "") + "@light.com";
  const password = genPass();

  saveAccount(email, username, password, interaction.user.id);

  const embed = new EmbedBuilder()
    .setTitle("🏟️ Project LIGHT Account Created")
    .setDescription("Welcome to Project LIGHT! Chapter 5 – Season 1")
    .setColor(0xd4af37)
    .addFields(
      { name: "👤 Username", value: username, inline: false },
      { name: "📧 Email", value: email, inline: false },
      { name: "🔑 Password", value: `||${password}||`, inline: false },
      { name: "📦 Build", value: "28.30", inline: true },
      { name: "🌐 Server", value: "Project LIGHT", inline: true }
    )
    .setFooter({ text: "Project LIGHT Launcher • Keep this info safe!" })
    .setTimestamp();

  try {
    await interaction.user.send({ embeds: [embed] });
    await interaction.editReply({ content: "✅ Account created! Check your DMs.", ephemeral: true });
  } catch (e) {
    await interaction.editReply({ content: "❌ I couldn't DM you. Please enable your DMs and try again.", ephemeral: true });
  }
});

client.login(process.env.DISCORD_TOKEN);
