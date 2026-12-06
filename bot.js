const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const fs = require('fs');

const client = new Client({
    authStrategy: new LocalAuth()
});

// --- FICHIER POUR SAUVEGARDER LES POINTS ---
let data = {};
if (fs.existsSync('membres.json')) {
    data = JSON.parse(fs.readFileSync('membres.json'));
}

function sauvegarder() {
    fs.writeFileSync('membres.json', JSON.stringify(data, null, 2));
}

// --- LES GRADES ---
function getGrade(points) {
    if (points >= 1200) return "7. Légende des Timides";
    if (points >= 800) return "6. Pilier de la Table";
    if (points >= 500) return "5. Ancien Timide";
    if (points >= 300) return "4. Timide Confiant";
    if (points >= 150) return "3. Timide Actif";
    if (points >= 50) return "2. Timide Curieux";
    return "1. Nouveau Timide";
}

function getMembre(id) {
    if (!data[id]) {
        data[id] = { points: 0, dernierJour: Date.now() };
    }
    return data[id];
}

function ajouterPoints(id, nb, nom) {
    let membre = getMembre(id);
    let ancienGrade = getGrade(membre.points);
    membre.points += nb;
    let nouveauGrade = getGrade(membre.points);
    sauvegarder();
    return { ancienGrade, nouveauGrade, points: membre.points };
}

client.on('qr', (qr) => {
    qrcode.generate(qr, { small: true });
});

client.on('ready', () => {
    console.log('Bot prêt !');
});

// --- +5 POINTS CHAQUE JOUR ---
setInterval(() => {
    let maintenant = Date.now();
    for (let id in data) {
        let membre = data[id];
        // Si 24h sont passées
        if (maintenant - membre.dernierJour >= 24 * 60 * 60 * 1000) {
            membre.points += 5;
            membre.dernierJour = maintenant;
        }
    }
    sauvegarder();
}, 60 * 60 * 1000); // Vérifie chaque heure

client.on('message', async (message) => {
    const chat = await message.getChat();
    if (!chat.isGroup) return;

    const contact = await message.getContact();
    const senderId = contact.id._serialized;
    getMembre(senderId); // Crée le membre si nouveau

    const texte = message.body.trim();
    const mentions = await message.getMentions();
    const cible = mentions.length > 0 ? mentions[0] : null;

    // --- MENU ---
    if (texte === '!menu') {
        message.reply(
            `🎮 MENU JEUX - TABLE DES TIMIDES\n\n` +
            `!win @membre = Gagne une manche -> +2 points\n` +
            `!levelup @membre = Admin donne +10 points\n` +
            `!points @membre = Voir points et grade\n` +
            `!classement = Voir les 10 meilleurs`
        );
    }

    // --- !win -> +2 POINTS ---
    if (texte.startsWith('!win') && cible) {
        let idCible = cible.id._serialized;
        let res = ajouterPoints(idCible, 2, cible.pushname);
        message.reply(
            `🎉 @${cible.id.user} a gagné une manche ! +2 points\n` +
            `Total : ${res.points} points\nGrade : ${res.nouveauGrade}` +
            (res.ancienGrade !== res.nouveauGrade ? `\n🔥 FÉLICITATIONS, TU MONTES DE GRADE !` : ``)
        );
    }

    // --- !levelup -> +10 POINTS (ADMIN SEULEMENT) ---
    if (texte.startsWith('!levelup') && cible) {
        // Vérifie si celui qui envoie est admin
        let participant = chat.participants.find(p => p.id._serialized === senderId);
        if (participant && participant.isAdmin) {
            let idCible = cible.id._serialized;
            let res = ajouterPoints(idCible, 10, cible.pushname);
            message.reply(
                `⬆️ @${cible.id.user} a reçu +10 points de l'admin !\n` +
                `Total : ${res.points} points\nGrade : ${res.nouveauGrade}` +
                (res.ancienGrade !== res.nouveauGrade ? `\n🔥 NOUVEAU GRADE DÉBLOQUÉ !` : ``)
            );
        } else {
            message.reply(`Tu n'es pas admin, tu ne peux pas faire ça.`);
        }
    }

    // --- !points ---
    if (texte.startsWith('!points')) {
        let idAvoir = cible ? cible.id._serialized : senderId;
        let nomAvoir = cible ? cible.pushname : contact.pushname;
        let membre = getMembre(idAvoir);
        message.reply(
            `📊 ${nomAvoir}\nPoints : ${membre.points}\nGrade : ${getGrade(membre.points)}`
        );
    }

    // --- !classement ---
    if (texte === '!classement') {
        let classement = Object.entries(data)
            .sort((a, b) => b[1].points - a[1].points)
            .slice(0, 10);

        let texteClassement = `🏆 CLASSEMENT - TABLE DES TIMIDES\n\n`;
        classement.forEach((membre, index) => {
            texteClassement += `${index + 1}. ${membre[0].split('@')[0]} - ${membre[1].points} pts - ${getGrade(membre[1].points)}\n`;
        });
        message.reply(texteClassement);
    }
});

client.initialize();
