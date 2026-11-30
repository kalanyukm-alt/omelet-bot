const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    EmbedBuilder,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    MessageFlags,
    PermissionFlagsBits,
} = require('discord.js');
const crypto = require('node:crypto');
const { recordTransactionAudit } = require('../services/transactionAudit');
const { formatDiscordIdentity, sendLog } = require('../services/discordLog');
const { createPendingGankOrder, isGankConfigured } = require('../services/gankIntegration');

// ===== CONFIG: ข้อมูลตัวละคร (เพิ่มตัวใหม่แค่มาแก้ตรงนี้) =====
const ROLE_CONFIG = {
    buy_yuri:   { modalId: 'modal_yuri',  title: 'โดเนทให้ ยูริ (12 บาท)',  roleId: '1489704389198217367', roleName: 'ยูริ',  amount: 12  },
    buy_sena:   { modalId: 'modal_sena',  title: 'โดเนทให้ เซนะ (10 บาท)',  roleId: '1489705449094643872', roleName: 'เซนะ',  amount: 10  },
    buy_mirei:  { modalId: 'modal_mirei', title: 'โดเนทให้ มิเรย์ (20 บาท)', roleId: '1493224189841117278', roleName: 'มิเรย์', amount: 20  },
    buy_lalin:  { modalId: 'modal_lalin', title: 'โดเนทให้ ลลิน (15 บาท)',  roleId: '1492199679977586752', roleName: 'ลลิน',  amount: 15  },
    buy_yurim4: { modalId: 'modal_yurim4', title: 'โดเนทให้ ยูริ M4 (15 บาท)', roleId: '1492549297617502279', roleName: 'ยูริ M4', amount: 15 }, // 🎀 เพิ่มของ ยูริ M4 เรียบร้อย!
    buy_mirei_president: { modalId: 'modal_mirei_president', title: 'โดเนทให้ มิเรย์ - ประธานนักเรียน (15 บาท)', roleId: '1493215773663952906', roleName: 'มิเรย์ - ประธานนักเรียน', amount: 15 }, // 🍇 เพิ่มของ มิเรย์ - ประธานนักเรียน เรียบร้อย!
    buy_momoka: { modalId: 'modal_momoka', title: 'โดเนทให้ โมโมกะ (14 บาท)', roleId: '1493670409110028469', roleName: 'โมโมกะ', amount: 14 }, // 🧁 เพิ่มของ โมโมกะ เรียบร้อย!
    buy_melle: { modalId: 'modal_melle', title: 'โดเนทให้ เมล (14 บาท)', roleId: '1494326775314911242', roleName: 'เมล', amount: 14 }, // 🌸 เพิ่มของ เมล เรียบร้อย!
    buy_nillaya: { modalId: 'modal_nillaya', title: 'โดเนทให้ นิลยา (10 บาท)', roleId: '1495476449275023552', roleName: 'นิลยา', amount: 10 }, // ♣️ เพิ่มของ นิลยา เรียบร้อย!
    buy_jian: { modalId: 'modal_jian', title: 'โดเนทให้ จีอัน (10 บาท)', roleId: '1495986170411090000', roleName: 'จีอัน', amount: 10 }, // 🍆 เพิ่มของ จีอัน เรียบร้อย!
    buy_prim: { modalId: 'modal_prim', title: 'โดเนทให้ พริม (15 บาท)', roleId: '1495986401727090798', roleName: 'พริม', amount: 15 }, // 🐑 เพิ่มของ พริม เรียบร้อย!
    buy_jimin: { modalId: 'modal_jimin', title: 'โดเนทให้ จีมิน (15 บาท)', roleId: '1496895025156722688', roleName: 'จีมิน', amount: 15 }, // 🐾 เพิ่มของ จีมิน เรียบร้อย!
    buy_colette: { modalId: 'modal_colette', title: 'โดเนทให้ โคเล็ตต์ (12 บาท)', roleId: '1497209324005494944', roleName: 'โคเล็ตต์', amount: 12 }, // 🍦 เพิ่มของ โคเล็ตต์ เรียบร้อย!
    buy_florencia: { modalId: 'modal_florencia', title: 'โดเนทให้ ฟลอเรนเซีย (10 บาท)', roleId: '1499107236587245668', roleName: 'ฟลอเรนเซีย', amount: 10 }, // 🍧 เพิ่มของ ฟลอเรนเซีย เรียบร้อย!
    buy_lume: { modalId: 'modal_lume', title: 'โดเนทให้ ลูเม (10 บาท)', roleId: '1499995613649961000', roleName: 'ลูเม', amount: 10 }, // 🧸 เพิ่มของ ลูเม เรียบร้อย!
    buy_arcania: { modalId: 'modal_arcania', title: 'โดเนทให้ อาร์คาเนีย (10 บาท)', roleId: '1499995786069409812', roleName: 'อาร์คาเนีย', amount: 10 }, // 🐕 เพิ่มของ อาร์คาเนีย เรียบร้อย!
    buy_nethera: { modalId: 'modal_nethera', title: 'โดเนทให้ เนเธอร่า (10 บาท)', roleId: '1501427896278061136', roleName: 'เนเธอร่า', amount: 10 }, // 🧤 เพิ่มของ เนเธอร่า เรียบร้อย!
    buy_miraciel: { modalId: 'modal_miraciel', title: 'โดเนทให้ มิราเชียล (15 บาท)', roleId: '1502562825116323881', roleName: 'มิราเชียล', amount: 15 }, // 🔮 เพิ่มของ มิราเชียล เรียบร้อย!
    buy_mercia: { modalId: 'modal_mercia', title: 'โดเนทให้ เมอร์เซีย (15 บาท)', roleId: '1504571357520986304', roleName: 'เมอร์เซีย', amount: 15 }, // 🌹 เพิ่มของ เมอร์เซีย เรียบร้อย!
    buy_somjeed: { modalId: 'modal_somjeed', title: 'โดเนทให้ ส้มจี๊ด (10 บาท)', roleId: '1517102688779767829', roleName: 'ส้มจี๊ด', amount: 10 }, // 🍹 เพิ่มของ ส้มจี๊ด เรียบร้อย!
    buy_muna: { modalId: 'modal_muna', title: 'โดเนทให้ มูนา (10 บาท)', roleId: '1517943037253128406', roleName: 'มูนา', amount: 10 }, // 🖤 เพิ่มของ มูนา เรียบร้อย!
    buy_lalinn: { modalId: 'modal_lalinn', title: 'โดเนทให้ ลลิล (20 บาท)', roleId: '1518995242269937836', roleName: 'ลลิล', amount: 20 }, // 🤍 เพิ่มของ ลลิล เรียบร้อย!
    buy_cherry: { modalId: 'modal_cherry', title: 'โดเนทให้ เชอร์รี่ (20 บาท)', roleId: '1520031790243254312', roleName: 'เชอร์รี่', amount: 20 }, // 🍒 เพิ่มของ เชอร์รี่ เรียบร้อย!
    buy_ava: { modalId: 'modal_ava', title: 'โดเนทให้ เอวา (20 บาท)', roleId: '1520368884828475402', roleName: 'เอวา', amount: 20 }, // 📯 เพิ่มของ เอวา เรียบร้อย!
    buy_ilsier: { modalId: 'modal_ilsier', title: 'โดเนทให้ อิลเซียร์ (10 บาท)', roleId: '1520928768900993085', roleName: 'อิลเซียร์', amount: 10 }, // 🩵 เพิ่มของ อิลเซียร์ เรียบร้อย!
    buy_pinky: { modalId: 'modal_pinky', title: 'โดเนทให้ พิงกี้ (20 บาท)', roleId: '1522943041709805720', roleName: 'พิงกี้', amount: 20 }, // 👝 เพิ่มของ พิงกี้ เรียบร้อย!
    buy_kira: { modalId: 'modal_kira', title: 'โดเนทให้ คิรา (20 บาท)', roleId: '1525202804476743772', roleName: 'คิรา', amount: 20 }, // 🔮 เพิ่มของ คิรา เรียบร้อย!
    buy_ellie: { modalId: 'modal_ellie', title: 'โดเนทให้ เอลลี่ (20 บาท)', roleId: '1525206620777349140', roleName: 'เอลลี่', amount: 20 }, // ✨ เพิ่มของ เอลลี่ เรียบร้อย!
    buy_mochi: { modalId: 'modal_mochi', title: 'โดเนทให้ โมจิ (20 บาท)', roleId: '1525756834860896366', roleName: 'โมจิ', amount: 20 }, // 🩷 เพิ่มของ โมจิ เรียบร้อย!
    buy_pearl: { modalId: 'modal_pearl', title: 'โดเนทให้ เพิร์ล (20 บาท)', roleId: '1525758230427598908', roleName: 'เพิร์ล', amount: 20 }, // 🥻 เพิ่มของ เพิร์ล เรียบร้อย!
    buy_mina: { modalId: 'modal_mina', title: 'โดเนทให้ มีนา (50 บาท)', roleId: '1530063180968103996', roleName: 'มีนา', amount: 50 }, // 🖤 เพิ่มของ มีนา เรียบร้อย!
    buy_morvea: { modalId: 'modal_morvea', title: 'โดเนทให้ มอร์เวีย (50 บาท)', roleId: '1530765429402763315', roleName: 'มอร์เวีย', amount: 50 }, // 🤎 เพิ่มของ มอร์เวีย เรียบร้อย!
    buy_ivy: { modalId: 'modal_ivy', title: 'โดเนทให้ ไอวี่ (50 บาท)', roleId: '1531485909655093438', roleName: 'ไอวี่', amount: 50 }, // 🧈 เพิ่มของ ไอวี่ เรียบร้อย!
    buy_siya: { modalId: 'modal_siya', title: 'โดเนทให้ ซียา (50 บาท)', roleId: '1532699925371158558', roleName: 'ซียา', amount: 50 }, // 💄 เพิ่มของ ซียาเรียบร้อย!
    buy_pim: { modalId: 'modal_pim', title: 'โดเนทให้ พิม (50 บาท)', roleId: '1532978616529588355', roleName: 'พิม', amount: 50 }, // 🍥 เพิ่มของ พิม เรียบร้อย!
    buy_mew: { modalId: 'modal_mew', title: 'โดเนทให้ มิว (50 บาท)', roleId: '1535289114566336543', roleName: 'มิว', amount: 50 }, // 🍑 เพิ่มของ มิว เรียบร้อย!
    buy_mook: {modalId: 'modal_mook', title: 'โดเนทให้ มุก (50 บาท)', roleId: '1535535694271881307', roleName: 'มุก', amount: 50}, // 🖤 เพิ่มของมุก เรียบร้อย!
    buy_nari: { modalId: 'modal_nari', title: 'โดเนทให้ นาริ (55 บาท)', roleId: '1535866569295405137', roleName: 'นาริ', amount: 55 }, // 🖤 เพิ่มของ นาริ เรียบร้อย!
    buy_sia: { modalId: 'modal_sia', title: 'โดเนทให้ เซีย (55 บาท)', roleId: '1536518835161800825', roleName: 'เซีย', amount: 55 }, // 🤍 เพิ่มของ เซีย เรียบร้อย!
    buy_praew: { modalId: 'modal_praew', title: 'โดเนทให้ แพรว (50 บาท)', roleId: '1537670593875410974', roleName: 'แพรว', amount: 50 }, // 💜 เพิ่มของ แพรว เรียบร้อย!
    buy_punch: { modalId: 'modal_punch', title: 'โดเนทให้ พั้นช์ (55 บาท)', roleId: '1538023689910755409', roleName: 'พั้นช์', amount: 55 }, // 🩷 เพิ่มของ พั้นช์ เรียบร้อย!
    buy_seren: { modalId: 'modal_seren', title: 'โดเนทให้ เซเรน (55 บาท)', roleId: '1539765929099923546', roleName: 'เซเรน', amount: 55 }, // 💙 เพิ่มของ เซเรน เรียบร้อย!
    buy_aurea: { modalId: 'modal_aurea', title: 'โดเนทให้ ออเรีย (50 บาท)', roleId: '1540517583151829124', roleName: 'ออเรีย', amount: 50 }, // 🩵 เพิ่มของ ออเรีย เรียบร้อย!
    buy_lukwa: { modalId: 'modal_lukwa', title: 'โดเนทให้ ลูกหว้า (55 บาท)', roleId: '1543464539322974280', roleName: 'ลูกหว้า', amount: 55 }, // 🩷 เพิ่มของ ลูกหว้า เรียบร้อย!
    buy_sky: { modalId: 'modal_sky', title: 'โดเนทให้ สกาย (55 บาท)', roleId: '1544153385723240448', roleName: 'สกาย', amount: 55 }, // 🩵 เพิ่มของ สกาย เรียบร้อย!
    buy_yumi: { modalId: 'modal_yumi', title: 'โดเนทให้ ยูมิ (50 บาท)', roleId: '1544855841948180530', roleName: 'ยูมิ', amount: 50 }, // 🎱 เพิ่มของ ยูมิ เรียบร้อย!
    buy_gigi: { modalId: 'modal_gigi', title: 'โดเนทให้ จีจี้ (50 บาท)', roleId: '1546346240650772520', roleName: 'จีจี้', amount: 50 }, // 🧡 เพิ่มของ จีจี้ เรียบร้อย!
    buy_mila: { modalId: 'modal_mila', title: 'โดเนทให้ มิล่า (55 บาท)', roleId: '1547785514013302934', roleName: 'มิล่า', amount: 55 }, // 💚 เพิ่มของ มิล่า เรียบร้อย!
    buy_yada: { modalId: 'modal_yada', title: 'โดเนทให้ ญาดา (55 บาท)', roleId: '1548110478683807794', roleName: 'ญาดา', amount: 55 }, // ❤️ เพิ่มของ ญาดา เรียบร้อย!
}; 

const MODAL_TO_ENTRY = Object.fromEntries(
    Object.entries(ROLE_CONFIG).map(([configKey, config]) => [config.modalId, { configKey, config }])
);

const DEFAULT_SERVICE_HOURS = '18:00 น. – 24:00 น.';
const DEFAULT_REJECT_REASON = 'ซองไม่ผ่านการตรวจสอบ (ยอดไม่ครบ / ซองถูกใช้ไปแล้ว / ไม่ใช่ซองแบบคนเดียว)';
const USER_COOLDOWN_MS = 15_000;
const MAX_TRACKED_VOUCHERS = 5_000;
const TRUE_MONEY_BUTTON_PREFIX = 'pay_truemoney:';
const GANK_BUTTON_PREFIX = 'pay_gank:';
const APPROVE_BUTTON_PREFIX = 'tma:';
const REJECT_BUTTON_PREFIX = 'tmr:';
const REJECT_MODAL_PREFIX = 'tmrm:';
const REQUEST_ID_PATTERN = /^[A-F0-9]{6}$/;
const DISCORD_ID_PATTERN = /^\d{17,22}$/;

const activeUsers = new Set();
const activeReviewActions = new Set();
const submittedVouchers = new Map();
const requestFingerprints = new Map();
const userCooldowns = new Map();

function parseTrueMoneyLink(value) {
    if (typeof value !== 'string' || value.length > 300) return null;

    try {
        const url = new URL(value.trim());
        const voucherHash = url.searchParams.get('v');
        const hasOneVoucherHash = url.searchParams.getAll('v').length === 1;

        if (
            url.protocol !== 'https:' ||
            url.hostname !== 'gift.truemoney.com' ||
            url.pathname !== '/campaign/' ||
            !hasOneVoucherHash ||
            !/^[a-zA-Z0-9]{8,128}$/.test(voucherHash ?? '')
        ) {
            return null;
        }

        return voucherHash;
    } catch {
        return null;
    }
}

function getTrueMoneyReviewChannelId() {
    const channelId = (process.env.TRUEMONEY_REVIEW_CHANNEL || process.env.LOG_CHANNEL || '').trim();
    return channelId || null;
}

function getTrueMoneyServiceHours() {
    const configured = (process.env.TRUEMONEY_SERVICE_HOURS ?? '').trim();
    return configured || DEFAULT_SERVICE_HOURS;
}

function getTrueMoneyMode() {
    const rawMode = (process.env.TRUEMONEY_MODE ?? '').trim().toLowerCase();
    if (!rawMode || ['off', 'false', 'disabled'].includes(rawMode)) return null;
    if (!getTrueMoneyReviewChannelId()) return null;
    if (['manual', 'auto', 'verify', 'on', 'true'].includes(rawMode)) return 'manual';
    return null;
}

function isReviewAdmin(interaction) {
    return Boolean(
        interaction.inGuild?.()
        && (
            interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
            || interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)
        )
    );
}

function voucherFingerprint(voucherHash) {
    return crypto.createHash('sha256').update(voucherHash).digest('hex');
}

function pruneCooldowns(now) {
    if (userCooldowns.size < 1_000) return;
    for (const [userId, startedAt] of userCooldowns) {
        if (now - startedAt >= USER_COOLDOWN_MS) userCooldowns.delete(userId);
    }
}

function pruneVoucherTracking() {
    while (submittedVouchers.size > MAX_TRACKED_VOUCHERS) {
        const oldestKey = submittedVouchers.keys().next().value;
        const entry = submittedVouchers.get(oldestKey);
        submittedVouchers.delete(oldestKey);
        if (entry?.requestCode) requestFingerprints.delete(entry.requestCode);
    }
}

function acquireSubmissionSlot(userId, fingerprint, now = Date.now()) {
    pruneCooldowns(now);
    const lastStartedAt = userCooldowns.get(userId);

    if (activeUsers.has(userId)) return { ok: false, reason: 'user_busy' };
    if (lastStartedAt && now - lastStartedAt < USER_COOLDOWN_MS) {
        return {
            ok: false,
            reason: 'cooldown',
            retryAfterSeconds: Math.ceil((USER_COOLDOWN_MS - (now - lastStartedAt)) / 1_000),
        };
    }

    const existingVoucher = submittedVouchers.get(fingerprint);
    if (existingVoucher && existingVoucher.status !== 'rejected') {
        return { ok: false, reason: 'duplicate_voucher', requestCode: existingVoucher.requestCode };
    }

    userCooldowns.set(userId, now);
    activeUsers.add(userId);
    return { ok: true };
}

function releaseSubmissionSlot(userId) {
    activeUsers.delete(userId);
}

function trackSubmittedVoucher(fingerprint, requestCode) {
    submittedVouchers.set(fingerprint, { requestCode, status: 'pending' });
    requestFingerprints.set(requestCode, fingerprint);
    pruneVoucherTracking();
}

function markTrackedVoucherStatus(requestCode, status) {
    const fingerprint = requestFingerprints.get(requestCode);
    if (!fingerprint) return;
    const entry = submittedVouchers.get(fingerprint);
    if (entry) entry.status = status;
}

async function getFulfillmentTarget(guild, userId, config) {
    if (!guild) {
        return { ok: false, message: '❌ ระบบรับซองได้เฉพาะในเซิร์ฟเวอร์ Discord เท่านั้นครับ' };
    }

    let member;
    try {
        member = await guild.members.fetch(userId);
    } catch {
        return { ok: false, message: `❌ ไม่พบสมาชิก <@${userId}> ในเซิร์ฟเวอร์ (อาจออกจากเซิร์ฟเวอร์ไปแล้ว)` };
    }

    const [role, botMember] = await Promise.all([
        guild.roles.fetch(config.roleId),
        guild.members.me ? Promise.resolve(guild.members.me) : guild.members.fetchMe(),
    ]);

    if (!role) {
        return { ok: false, message: '❌ ยังไม่พบยศนี้ในเซิร์ฟเวอร์ กรุณาแจ้งแอดมินครับ' };
    }
    if (
        role.managed ||
        !botMember.permissions.has(PermissionFlagsBits.ManageRoles) ||
        botMember.roles.highest.comparePositionTo(role) <= 0
    ) {
        return { ok: false, message: '❌ บอทยังไม่สามารถมอบยศนี้ได้ กรุณาแจ้งแอดมินให้ตรวจสิทธิ์และลำดับยศครับ' };
    }

    return { ok: true, member, role };
}

async function notifyUser(client, userId, content) {
    try {
        const user = await client.users.fetch(userId);
        await user.send(content);
        return true;
    } catch {
        return false;
    }
}

async function sendSeparateLogIfNeeded(client, reviewChannelId, content) {
    const logChannelId = (process.env.LOG_CHANNEL ?? '').trim();
    if (!logChannelId || logChannelId === reviewChannelId) return;
    await sendLog(client, content);
}

function buildTrueMoneyModal(config) {
    const serviceHours = getTrueMoneyServiceHours();
    const baseTitle = `ซอง TrueMoney • ${config.amount} บาท`;
    const compactHours = serviceHours.replace(/\s*น\.\s*/g, '').replace(/\s*[–-]\s*/g, '-').trim();
    const titledWithHours = `${baseTitle} (${compactHours})`;
    const title = titledWithHours.length <= 45 ? titledWithHours : baseTitle.slice(0, 45);

    const modal = new ModalBuilder()
        .setCustomId(config.modalId)
        .setTitle(title);

    const labelWithHours = `วางลิงก์ซอง (แอดมินตรวจ ${compactHours})`;
    const label = labelWithHours.length <= 45 ? labelWithHours : 'วางลิงก์ซองอั่งเปา TrueMoney ที่นี่';

    const linkInput = new TextInputBuilder()
        .setCustomId('truemoney_link')
        .setLabel(label)
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('https://gift.truemoney.com/campaign/?v=...')
        .setMaxLength(300)
        .setRequired(true);

    modal.addComponents(new ActionRowBuilder().addComponents(linkInput));
    return modal;
}

function buildReviewEmbed({ requestCode, buyerUserId, discordIdentity, config, voucherUrl, serviceHours }) {
    return new EmbedBuilder()
        .setColor('#ff8c00')
        .setTitle(`🟠 คำขอตรวจซอง TrueMoney • ${requestCode}`)
        .addFields(
            { name: 'ผู้ซื้อ', value: `<@${buyerUserId}>\n${discordIdentity}`, inline: false },
            { name: 'ตัวละคร / ยศ', value: `**${config.roleName}** (<@&${config.roleId}>)`, inline: true },
            { name: 'ยอดที่ต้องได้รับ', value: `**${config.amount} บาท** (ซองแบบคนเดียว)`, inline: true },
            { name: 'สถานะ', value: `⏳ รอแอดมินกดรับซองและตรวจสอบ (${serviceHours})`, inline: false },
            { name: 'ลิงก์ซองอั่งเปา', value: voucherUrl, inline: false },
        )
        .setFooter({ text: 'เปิดลิงก์กดรับซองด้วยตัวเองก่อน แล้วค่อยกดปุ่มอนุมัติหรือปฏิเสธด้านล่าง' })
        .setTimestamp();
}

function buildReviewActionRow({ shortId, buyerUserId, configKey, voucherUrl }) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setStyle(ButtonStyle.Link)
            .setLabel('เปิดหน้าซอง TrueMoney')
            .setEmoji('🔗')
            .setURL(voucherUrl),
        new ButtonBuilder()
            .setCustomId(`${APPROVE_BUTTON_PREFIX}${shortId}:${buyerUserId}:${configKey}`)
            .setLabel('รับเงินแล้ว / มอบยศ')
            .setEmoji('✅')
            .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
            .setCustomId(`${REJECT_BUTTON_PREFIX}${shortId}:${buyerUserId}:${configKey}`)
            .setLabel('ปฏิเสธ')
            .setEmoji('❌')
            .setStyle(ButtonStyle.Danger),
    );
}

function buildCompletedReviewEmbed(existingEmbed, { requestCode, buyerUserId, config, reviewerId, approved, reason }) {
    const statusText = approved
        ? `✅ อนุมัติและมอบยศแล้วโดย <@${reviewerId}>`
        : `❌ ปฏิเสธโดย <@${reviewerId}>`;

    const existingFields = Array.isArray(existingEmbed?.fields) ? existingEmbed.fields : [];
    const fields = existingFields.length > 0
        ? existingFields.map(field => {
            if (field.name === 'สถานะ') return { name: field.name, value: statusText, inline: Boolean(field.inline) };
            if (field.name === 'ลิงก์ซองอั่งเปา') return { name: field.name, value: '🔒 ซ่อนลิงก์หลังดำเนินการเสร็จแล้ว', inline: Boolean(field.inline) };
            return { name: field.name, value: field.value, inline: Boolean(field.inline) };
        })
        : [
            { name: 'ผู้ซื้อ', value: `<@${buyerUserId}>`, inline: false },
            { name: 'ตัวละคร / ยศ', value: `**${config.roleName}** (<@&${config.roleId}>)`, inline: true },
            { name: 'ยอดที่ต้องได้รับ', value: `**${config.amount} บาท**`, inline: true },
            { name: 'สถานะ', value: statusText, inline: false },
        ];

    if (!approved && reason) {
        fields.push({ name: 'เหตุผลที่ปฏิเสธ', value: reason, inline: false });
    }

    return new EmbedBuilder()
        .setColor(approved ? '#2ecc71' : '#e74c3c')
        .setTitle(`${approved ? '🟢' : '🔴'} คำขอตรวจซอง TrueMoney • ${requestCode}`)
        .setFields(fields)
        .setFooter({ text: approved ? 'อนุมัติและมอบยศเรียบร้อยแล้ว' : 'ปฏิเสธรายการเรียบร้อยแล้ว' })
        .setTimestamp();
}

function buildCompletedActionRow(shortId, approved) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tm_done:${shortId}`)
            .setLabel(approved ? 'อนุมัติแล้ว' : 'ปฏิเสธแล้ว')
            .setEmoji(approved ? '✅' : '❌')
            .setStyle(approved ? ButtonStyle.Success : ButtonStyle.Danger)
            .setDisabled(true),
    );
}

function buildRejectReasonModal({ shortId, requestCode, buyerUserId, reviewMessageId, configKey }) {
    const modal = new ModalBuilder()
        .setCustomId(`${REJECT_MODAL_PREFIX}${shortId}:${buyerUserId}:${reviewMessageId}:${configKey}`)
        .setTitle(`ปฏิเสธซอง • ${requestCode}`);

    const reasonInput = new TextInputBuilder()
        .setCustomId('reject_reason')
        .setLabel('เหตุผลที่ปฏิเสธ (ไม่ใส่ก็ได้)')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('เช่น ยอดเงินไม่ครบ / ซองถูกใช้ไปแล้ว / ไม่ใช่ซองแบบคนเดียว')
        .setMaxLength(300)
        .setRequired(false);

    modal.addComponents(new ActionRowBuilder().addComponents(reasonInput));
    return modal;
}

function parseReviewActionCustomId(customId) {
    let action = null;
    let payload = '';
    if (customId.startsWith(APPROVE_BUTTON_PREFIX)) {
        action = 'approve';
        payload = customId.slice(APPROVE_BUTTON_PREFIX.length);
    } else if (customId.startsWith(REJECT_BUTTON_PREFIX)) {
        action = 'reject';
        payload = customId.slice(REJECT_BUTTON_PREFIX.length);
    } else {
        return null;
    }

    const parts = payload.split(':');
    if (parts.length !== 3) return null;
    const [shortId, buyerUserId, configKey] = parts;
    if (!REQUEST_ID_PATTERN.test(shortId) || !DISCORD_ID_PATTERN.test(buyerUserId) || !Object.hasOwn(ROLE_CONFIG, configKey)) {
        return null;
    }

    return { action, shortId, requestCode: `TM-${shortId}`, buyerUserId, configKey, config: ROLE_CONFIG[configKey] };
}

function parseRejectModalCustomId(customId) {
    if (!customId.startsWith(REJECT_MODAL_PREFIX)) return null;
    const parts = customId.slice(REJECT_MODAL_PREFIX.length).split(':');
    if (parts.length !== 4) return null;
    const [shortId, buyerUserId, reviewMessageId, configKey] = parts;
    if (
        !REQUEST_ID_PATTERN.test(shortId)
        || !DISCORD_ID_PATTERN.test(buyerUserId)
        || !DISCORD_ID_PATTERN.test(reviewMessageId)
        || !Object.hasOwn(ROLE_CONFIG, configKey)
    ) {
        return null;
    }

    return { shortId, requestCode: `TM-${shortId}`, buyerUserId, reviewMessageId, configKey, config: ROLE_CONFIG[configKey] };
}

function isReviewMessageCompleted(message) {
    if (!message?.components?.length) return false;
    for (const row of message.components) {
        const components = row.components ?? [];
        for (const component of components) {
            const id = component.customId ?? component.custom_id ?? '';
            if ((id.startsWith(APPROVE_BUTTON_PREFIX) || id.startsWith(REJECT_BUTTON_PREFIX)) && !component.disabled) {
                return false;
            }
        }
    }
    return true;
}

async function handleApproveReview(interaction, reviewAction) {
    if (!isReviewAdmin(interaction)) {
        return await interaction.reply({
            flags: MessageFlags.Ephemeral,
            content: '❌ ปุ่มนี้ใช้ได้เฉพาะแอดมินเซิร์ฟเวอร์ครับ',
        });
    }

    if (isReviewMessageCompleted(interaction.message)) {
        return await interaction.reply({
            flags: MessageFlags.Ephemeral,
            content: `⚠️ รายการ **${reviewAction.requestCode}** ถูกดำเนินการไปแล้วครับ`,
        });
    }

    if (activeReviewActions.has(reviewAction.requestCode)) {
        return await interaction.reply({
            flags: MessageFlags.Ephemeral,
            content: `⏳ รายการ **${reviewAction.requestCode}** กำลังถูกดำเนินการอยู่ครับ`,
        });
    }

    activeReviewActions.add(reviewAction.requestCode);
    try {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const target = await getFulfillmentTarget(interaction.guild, reviewAction.buyerUserId, reviewAction.config);
        if (!target.ok) {
            await interaction.editReply(target.message);
            return;
        }

        await target.member.roles.add(
            target.role,
            `Manual TrueMoney voucher ${reviewAction.requestCode} approved by ${interaction.user.tag ?? interaction.user.username}`,
        );

        markTrackedVoucherStatus(reviewAction.requestCode, 'approved');
        await recordTransactionAudit({
            status: 'manual_approved',
            requestCode: reviewAction.requestCode,
            voucherFingerprint: requestFingerprints.get(reviewAction.requestCode) ?? null,
            discordUserId: reviewAction.buyerUserId,
            guildId: interaction.guildId,
            roleId: reviewAction.config.roleId,
            roleName: reviewAction.config.roleName,
            expectedAmountSatang: reviewAction.config.amount * 100,
            reviewedBy: interaction.user.id,
        });

        const completedEmbed = buildCompletedReviewEmbed(interaction.message?.embeds?.[0], {
            requestCode: reviewAction.requestCode,
            buyerUserId: reviewAction.buyerUserId,
            config: reviewAction.config,
            reviewerId: interaction.user.id,
            approved: true,
        });
        await interaction.message?.edit?.({
            embeds: [completedEmbed],
            components: [buildCompletedActionRow(reviewAction.shortId, true)],
        }).catch(error => console.error('[WARN] อัปเดตข้อความตรวจซองไม่สำเร็จ:', error.message));

        const dmSent = await notifyUser(
            interaction.client,
            reviewAction.buyerUserId,
            `✅ แอดมินตรวจสอบซอง TrueMoney รหัส **${reviewAction.requestCode}** เรียบร้อยแล้ว และมอบยศ **${reviewAction.config.roleName}** ให้คุณแล้วครับ 🎉`,
        );

        await sendSeparateLogIfNeeded(
            interaction.client,
            interaction.channelId,
            `🟢 **[TrueMoney อนุมัติแล้ว]** ผู้ซื้อ: <@${reviewAction.buyerUserId}> | ยศ: **${reviewAction.config.roleName}** (${reviewAction.config.amount} บาท) | รหัส: \`${reviewAction.requestCode}\` | แอดมิน: ${formatDiscordIdentity(interaction.user)}`,
        );

        const dmNote = dmSent ? '' : '\n*(หมายเหตุ: ส่ง DM แจ้งลูกค้าไม่ได้ แต่ได้มอบยศให้เรียบร้อยแล้ว)*';
        await interaction.editReply(`✅ มอบยศ **${reviewAction.config.roleName}** ให้ <@${reviewAction.buyerUserId}> เรียบร้อยแล้วครับ (รหัส \`${reviewAction.requestCode}\`)${dmNote}`);
    } catch (error) {
        console.error('[ERROR] manual TrueMoney approve:', error.message);
        await interaction.editReply(`❌ มอบยศไม่สำเร็จ: ${error.message}`).catch(() => {});
    } finally {
        activeReviewActions.delete(reviewAction.requestCode);
    }
}

async function handleRejectModalSubmit(interaction, rejectInfo) {
    if (!isReviewAdmin(interaction)) {
        return await interaction.reply({
            flags: MessageFlags.Ephemeral,
            content: '❌ คำสั่งนี้ใช้ได้เฉพาะแอดมินเซิร์ฟเวอร์ครับ',
        });
    }

    if (activeReviewActions.has(rejectInfo.requestCode)) {
        return await interaction.reply({
            flags: MessageFlags.Ephemeral,
            content: `⏳ รายการ **${rejectInfo.requestCode}** กำลังถูกดำเนินการอยู่ครับ`,
        });
    }

    activeReviewActions.add(rejectInfo.requestCode);
    try {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const rawReason = interaction.fields.getTextInputValue('reject_reason')?.trim() ?? '';
        const reason = rawReason || DEFAULT_REJECT_REASON;

        let reviewMessage = null;
        if (interaction.channel?.messages?.fetch) {
            reviewMessage = await interaction.channel.messages.fetch(rejectInfo.reviewMessageId).catch(() => null);
        }

        if (isReviewMessageCompleted(reviewMessage)) {
            await interaction.editReply(`⚠️ รายการ **${rejectInfo.requestCode}** ถูกดำเนินการไปแล้วครับ`);
            return;
        }

        markTrackedVoucherStatus(rejectInfo.requestCode, 'rejected');
        await recordTransactionAudit({
            status: 'manual_rejected',
            requestCode: rejectInfo.requestCode,
            voucherFingerprint: requestFingerprints.get(rejectInfo.requestCode) ?? null,
            discordUserId: rejectInfo.buyerUserId,
            guildId: interaction.guildId,
            roleId: rejectInfo.config.roleId,
            roleName: rejectInfo.config.roleName,
            expectedAmountSatang: rejectInfo.config.amount * 100,
            reason,
            reviewedBy: interaction.user.id,
        });

        if (reviewMessage?.edit) {
            const completedEmbed = buildCompletedReviewEmbed(reviewMessage.embeds?.[0], {
                requestCode: rejectInfo.requestCode,
                buyerUserId: rejectInfo.buyerUserId,
                config: rejectInfo.config,
                reviewerId: interaction.user.id,
                approved: false,
                reason,
            });
            await reviewMessage.edit({
                embeds: [completedEmbed],
                components: [buildCompletedActionRow(rejectInfo.shortId, false)],
            }).catch(error => console.error('[WARN] อัปเดตข้อความปฏิเสธซองไม่สำเร็จ:', error.message));
        }

        const dmSent = await notifyUser(
            interaction.client,
            rejectInfo.buyerUserId,
            `❌ ซอง TrueMoney รหัส **${rejectInfo.requestCode}** สำหรับยศ **${rejectInfo.config.roleName}** ไม่ผ่านการตรวจสอบครับ\nเหตุผล: **${reason}**\nหากมีข้อสงสัยกรุณาติดต่อแอดมินพร้อมรหัส **${rejectInfo.requestCode}** ครับ`,
        );

        await sendSeparateLogIfNeeded(
            interaction.client,
            interaction.channelId,
            `🔴 **[TrueMoney ปฏิเสธแล้ว]** ผู้ซื้อ: <@${rejectInfo.buyerUserId}> | ยศ: **${rejectInfo.config.roleName}** (${rejectInfo.config.amount} บาท) | รหัส: \`${rejectInfo.requestCode}\` | เหตุผล: ${reason} | แอดมิน: ${formatDiscordIdentity(interaction.user)}`,
        );

        const dmNote = dmSent ? '' : '\n*(หมายเหตุ: ส่ง DM แจ้งลูกค้าไม่ได้ ลูกค้าอาจปิด DM ไว้)*';
        await interaction.editReply(`❌ ปฏิเสธรายการ **${rejectInfo.requestCode}** ของ <@${rejectInfo.buyerUserId}> เรียบร้อยแล้วครับ${dmNote}`);
    } catch (error) {
        console.error('[ERROR] manual TrueMoney reject:', error.message);
        await interaction.editReply(`❌ บันทึกการปฏิเสธไม่สำเร็จ: ${error.message}`).catch(() => {});
    } finally {
        activeReviewActions.delete(rejectInfo.requestCode);
    }
}

module.exports = {
    name: 'interactionCreate',
    async execute(interaction) {
        if (interaction.isButton()) {
            const { customId } = interaction;

            const reviewAction = parseReviewActionCustomId(customId);
            if (reviewAction) {
                if (reviewAction.action === 'approve') {
                    return await handleApproveReview(interaction, reviewAction);
                }

                if (!isReviewAdmin(interaction)) {
                    return await interaction.reply({
                        flags: MessageFlags.Ephemeral,
                        content: '❌ ปุ่มนี้ใช้ได้เฉพาะแอดมินเซิร์ฟเวอร์ครับ',
                    });
                }

                if (isReviewMessageCompleted(interaction.message)) {
                    return await interaction.reply({
                        flags: MessageFlags.Ephemeral,
                        content: `⚠️ รายการ **${reviewAction.requestCode}** ถูกดำเนินการไปแล้วครับ`,
                    });
                }

                return await interaction.showModal(buildRejectReasonModal({
                    shortId: reviewAction.shortId,
                    requestCode: reviewAction.requestCode,
                    buyerUserId: reviewAction.buyerUserId,
                    reviewMessageId: interaction.message.id,
                    configKey: reviewAction.configKey,
                }));
            }

            const gankRequested = customId.startsWith(GANK_BUTTON_PREFIX);
            const trueMoneyRequested = customId.startsWith(TRUE_MONEY_BUTTON_PREFIX);
            const prefix = gankRequested ? GANK_BUTTON_PREFIX : trueMoneyRequested ? TRUE_MONEY_BUTTON_PREFIX : '';
            const configKey = customId.slice(prefix.length);
            if (!Object.hasOwn(ROLE_CONFIG, configKey)) return;

            const config = ROLE_CONFIG[configKey];
            const mode = getTrueMoneyMode();
            if (gankRequested || !mode) {
                const reply = await createPendingGankOrder(interaction, configKey, config);
                return await interaction.reply(reply);
            }

            if (trueMoneyRequested || !isGankConfigured()) {
                return await interaction.showModal(buildTrueMoneyModal(config));
            }

            const serviceHours = getTrueMoneyServiceHours();
            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId(`${GANK_BUTTON_PREFIX}${configKey}`)
                    .setLabel('จ่ายผ่าน Gank')
                    .setStyle(ButtonStyle.Primary),
                new ButtonBuilder()
                    .setCustomId(`${TRUE_MONEY_BUTTON_PREFIX}${configKey}`)
                    .setLabel('จ่ายด้วย TrueMoney')
                    .setEmoji('🟠')
                    .setStyle(ButtonStyle.Secondary),
            );
            return await interaction.reply({
                content: [
                    `เลือกวิธีชำระสำหรับ **${config.roleName} — ${config.amount} บาท**`,
                    '',
                    '• **จ่ายผ่าน Gank** — ตรวจยอดและมอบยศให้อัตโนมัติทันที',
                    `• **จ่ายด้วย TrueMoney (ซองอั่งเปา)** — แอดมินกดรับซองและมอบยศให้ในช่วงเวลา **${serviceHours}**`,
                ].join('\n'),
                flags: MessageFlags.Ephemeral,
                components: [row],
            });
        }

        // ─── กรอก Modal → ประมวลผล ───
        if (!interaction.isModalSubmit()) return;

        const rejectInfo = parseRejectModalCustomId(interaction.customId);
        if (rejectInfo) {
            return await handleRejectModalSubmit(interaction, rejectInfo);
        }

        if (!Object.hasOwn(MODAL_TO_ENTRY, interaction.customId)) return;
        const { configKey, config } = MODAL_TO_ENTRY[interaction.customId];
        const discordIdentity = formatDiscordIdentity(interaction.user);

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const mode = getTrueMoneyMode();
        if (!mode) {
            await interaction.editReply('❌ ช่องทางซอง TrueMoney ยังไม่เปิดใช้งาน กรุณาเลือก Gank จากปุ่มตัวละครครับ');
            return;
        }

        const voucherHash = parseTrueMoneyLink(interaction.fields.getTextInputValue('truemoney_link'));
        if (!voucherHash) {
            await interaction.editReply('❌ ลิงก์ไม่ถูกต้องครับ กรุณาใช้ลิงก์ซองอั่งเปา TrueMoney (`https://gift.truemoney.com/campaign/?v=...`) เท่านั้น');
            return;
        }

        const fingerprint = voucherFingerprint(voucherHash);
        const slot = acquireSubmissionSlot(interaction.user.id, fingerprint);
        const serviceHours = getTrueMoneyServiceHours();
        if (!slot.ok) {
            const messages = {
                user_busy: '⏳ ระบบกำลังส่งรายการก่อนหน้าของคุณอยู่ กรุณารอสักครู่ครับ',
                cooldown: `⏳ กรุณารออีกประมาณ **${slot.retryAfterSeconds} วินาที** แล้วลองใหม่ครับ`,
                duplicate_voucher: `⚠️ ลิงก์ซองนี้ถูกส่งเข้าระบบไปแล้วครับ (รหัส \`${slot.requestCode}\`) แอดมินจะตรวจสอบและดำเนินการให้ในช่วงเวลา **${serviceHours}** ครับ`,
            };
            await interaction.editReply(messages[slot.reason]);
            return;
        }

        try {
            if (!interaction.inGuild?.() || !interaction.guild) {
                await interaction.editReply('❌ ระบบรับซองได้เฉพาะในเซิร์ฟเวอร์ Discord เท่านั้นครับ');
                return;
            }

            const target = await getFulfillmentTarget(interaction.guild, interaction.user.id, config);
            if (!target.ok) {
                await interaction.editReply(target.message);
                return;
            }

            const reviewChannelId = getTrueMoneyReviewChannelId();
            const reviewChannel = interaction.client.channels.cache.get(reviewChannelId)
                ?? await interaction.client.channels.fetch(reviewChannelId);
            if (!reviewChannel?.isTextBased?.()) {
                throw new Error('ไม่พบห้องสำหรับส่งคำขอตรวจซอง TrueMoney');
            }

            const shortId = crypto.randomBytes(3).toString('hex').toUpperCase();
            const requestCode = `TM-${shortId}`;
            const voucherUrl = `https://gift.truemoney.com/campaign/?v=${voucherHash}`;

            await reviewChannel.send({
                embeds: [buildReviewEmbed({
                    requestCode,
                    buyerUserId: interaction.user.id,
                    discordIdentity,
                    config,
                    voucherUrl,
                    serviceHours,
                })],
                components: [buildReviewActionRow({
                    shortId,
                    buyerUserId: interaction.user.id,
                    configKey,
                    voucherUrl,
                })],
                allowedMentions: { parse: [] },
            });

            trackSubmittedVoucher(fingerprint, requestCode);
            await recordTransactionAudit({
                status: 'manual_submitted',
                requestCode,
                voucherFingerprint: fingerprint,
                discordUserId: interaction.user.id,
                discordTag: interaction.user.tag ?? interaction.user.username,
                guildId: interaction.guildId,
                roleId: config.roleId,
                roleName: config.roleName,
                expectedAmountSatang: config.amount * 100,
            });

            await interaction.editReply([
                '✅ **ส่งลิงก์ซองอั่งเปา TrueMoney ให้แอดมินเรียบร้อยแล้วครับ!**',
                `รหัสรายการ: **\`${requestCode}\`**`,
                `ตัวละคร / ยศ: **${config.roleName}** (**${config.amount} บาท**)`,
                '',
                `⏰ **เวลาทำการ:** แอดมินจะเข้ามาตรวจสอบ กดรับซอง และมอบยศให้ในช่วงเวลา **${serviceHours}** ครับ`,
                '📩 เมื่อแอดมินดำเนินการเสร็จ บอทจะมอบยศและแจ้งผลทาง DM อัตโนมัติ',
                '⚠️ กรุณาใช้ซองแบบ **ส่งให้คนเดียว** ที่มียอดครบตามราคา และอย่ากดรับซองคืนเองก่อนแอดมินตรวจสอบนะครับ',
            ].join('\n'));
        } catch (error) {
            const errorMessage = String(error?.message ?? error).replaceAll(voucherHash, '[voucher]');
            console.error('[ERROR] interactionCreate (manual TrueMoney):', errorMessage);
            await recordTransactionAudit({
                status: 'manual_submit_error',
                voucherFingerprint: fingerprint,
                discordUserId: interaction.user.id,
                discordTag: interaction.user.tag ?? interaction.user.username,
                guildId: interaction.guildId,
                roleId: config.roleId,
                roleName: config.roleName,
                error: errorMessage,
            });
            await interaction.editReply('❌ ส่งลิงก์ซองให้แอดมินไม่สำเร็จ กรุณาลองใหม่หรือแจ้งแอดมินครับ').catch(() => {});
        } finally {
            releaseSubmissionSlot(interaction.user.id);
        }
    },
    _internals: {
        ROLE_CONFIG,
        DEFAULT_SERVICE_HOURS,
        parseTrueMoneyLink,
        getTrueMoneyMode,
        getTrueMoneyReviewChannelId,
        getTrueMoneyServiceHours,
        parseReviewActionCustomId,
        parseRejectModalCustomId,
        acquireSubmissionSlot,
        releaseSubmissionSlot,
        resetPaymentStateForTests() {
            activeUsers.clear();
            activeReviewActions.clear();
            submittedVouchers.clear();
            requestFingerprints.clear();
            userCooldowns.clear();
        },
    },
};
