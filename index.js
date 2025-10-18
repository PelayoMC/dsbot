const { Client, GatewayIntentBits } = require('discord.js');
const { token } = require('./config.json');
const handlePlay = require('./operations/play');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.MessageContent
    ]
});

client.once('clientReady', () => {
    console.log(`Bot de Música listo! Conectado como ${client.user.tag}`);
});

const prefix = 'bot!';
const options = new Map([
    ['play', new Set(['play', 'p'])],
    ['test', new Set(['test', 't'])]
]);
const queue = new Map(); // Mapa para manejar las colas de reproducción por servidor

client.on('messageCreate', async message => {
    if (!message.content.startsWith(prefix) || message.author.bot) return;

    // Parsear comando y argumentos: token justo después del prefix decide la operación
    let raw = message.content.slice(prefix.length).trim();          // e.g. "p canción" o "play canción"
    const parts = raw.split(/\s+/);
    const token = (parts.shift() || '').toLowerCase();             // e.g. "p" o "play"
    let busqueda = parts.join(' ');                                // resto: "canción"

    // Determinar la operación según el mapa de opciones
    let operation = null;
    for (const [op, synonyms] of options.entries()) {
        if (synonyms.has(token)) { operation = op; break; }
    }
    
    switch (operation) {
        case 'test': {
            return message.reply('TEST! El bot está funcionando correctamente. La búsqueda fue: ' + busqueda);
        }
        default: { // 'play' por defecto
            return handlePlay(message, busqueda, queue);
        }
    }
});



client.login(token);