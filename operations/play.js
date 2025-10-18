const { joinVoiceChannel, createAudioPlayer, createAudioResource, entersState, VoiceConnectionStatus, AudioPlayerStatus } = require('@discordjs/voice');
const play = require('play-dl'); // Librería para YouTube

/**
 * Función que busca y reproduce la canción.
 * @param {Guild} message - El mensaje recibido.
 * @param {Object} busqueda - La busqueda a reproducir.
 * @param {Map} queue - Mapa de colas por servidor (pasado desde index.js).
 */
module.exports = async function handlePlay(message, busqueda, queue) {
    // Obtener la información del canal de voz
    const canal_voz = message.member.voice.channel;
    if (!canal_voz) {
        return message.reply('❌ ¡Debes estar en un canal de voz para que reproduzca música!');
    }

    // Verificar permisos
    const permisos = canal_voz.permissionsFor(message.client.user);
    if (!permisos.has('CONNECT') || !permisos.has('SPEAK')) {
        return message.reply('❌ Necesito los permisos de "Conectar" y "Hablar" en ese canal de voz.');
    }

    if (!busqueda) {
        return message.reply('Por favor, dime qué canción quieres reproducir (Ej: `!play bohemian rhapsody`).');
    }

    // Obtener la cola para el servidor actual
    let serverQueue = queue.get(message.guild.id);

    // Búsqueda en YouTube
    let video;
    try {
        const searchResults = await play.search(busqueda, { limit: 1 });
        if (!searchResults.length) {
            return message.channel.send('❌ No encontré resultados para esa búsqueda.');
        }
        video = searchResults[0];
    } catch (error) {
        console.error(error);
        return message.channel.send('❌ Error al buscar la canción.');
    }

    // Inicializar la cola si no existe
    if (!serverQueue) {
        const queueContruct = {
            textChannel: message.channel,
            voiceChannel: canal_voz,
            connection: null,
            player: createAudioPlayer(),
            songs: [],
            volume: 5,
            playing: true,
        };

        queue.set(message.guild.id, queueContruct);
        serverQueue = queue.get(message.guild.id);
    }

    // Agregar la canción a la cola
    serverQueue.songs.push(video);
    message.channel.send(`🎵 **${video.title}** ha sido añadida a la cola.`);

    // Si no está conectado, conectarse y comenzar a reproducir
    if (!serverQueue.connection) {
        try {
            // Unirse al canal de voz
            const connection = joinVoiceChannel({
                channelId: canal_voz.id,
                guildId: message.guild.id,
                adapterCreator: message.guild.voiceAdapterCreator,
            });

            serverQueue.connection = connection;
            // Suscribir el reproductor a la conexión
            connection.subscribe(serverQueue.player);

            // Manejar eventos de conexión
            connection.on(VoiceConnectionStatus.Disconnected, () => {
                queue.delete(message.guild.id);
            });

            playSong(message.guild, serverQueue.songs[0], queue);

        } catch (err) {
            console.error(err);
            queue.delete(message.guild.id);
            return message.channel.send(err.toString());
        }
    }
}

/**
 * Función que reproduce la canción actual de la cola.
 * @param {Guild} guild - El servidor de Discord.
 * @param {Object} song - La canción a reproducir.
 * @param {Map} queue - Mapa de colas por servidor.
 */
async function playSong(guild, song, queue) {
    const serverQueue = queue.get(guild.id);

    if (!song) {
        if (serverQueue && serverQueue.textChannel) serverQueue.textChannel.send('🎶 ¡Fin de la cola de reproducción! Me desconecto.');
        if (serverQueue && serverQueue.connection) serverQueue.connection.destroy();
        queue.delete(guild.id);
        return;
    }

    try {
        // Obtener stream de YouTube
        const stream = await play.stream(song.url);
        const resource = createAudioResource(stream.stream, {
            inputType: stream.type,
        });

        // Reproducir el recurso
        serverQueue.player.play(resource);

        // Notificar que la canción está sonando
        serverQueue.textChannel.send(`▶️ **Reproduciendo ahora:** ${song.title}`);

        // Configurar el evento para pasar a la siguiente canción al terminar
        serverQueue.player.once(AudioPlayerStatus.Idle, () => {
            serverQueue.songs.shift(); // Elimina la canción actual
            playSong(guild, serverQueue.songs[0], queue); // Pasa a la siguiente
        });

    } catch (error) {
        console.error(error);
        serverQueue.textChannel.send('❌ No pude reproducir esta canción.');
        serverQueue.songs.shift(); // Saltar a la siguiente
        playSong(guild, serverQueue.songs[0], queue);
    }
}