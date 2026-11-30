const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const gankOrderStorePath = path.join(os.tmpdir(), `shopomelet-gank-interaction-${process.pid}.json`);
const transactionAuditPath = path.join(os.tmpdir(), `shopomelet-audit-interaction-${process.pid}.jsonl`);
process.env.GANK_ORDER_STORE_PATH = gankOrderStorePath;
process.env.TRANSACTION_AUDIT_PATH = transactionAuditPath;
process.env.GANK_STREAM_URL = 'https://stream.ganknow.com/00000000-0000-4000-8000-000000000001';
delete process.env.TRUEMONEY_MODE;
delete process.env.TRUEMONEY_REVIEW_CHANNEL;
delete process.env.TRUEMONEY_SERVICE_HOURS;

const interactionCreateEvent = require('../events/interactionCreate');
const {
    parseTrueMoneyLink,
    getTrueMoneyMode,
    parseReviewActionCustomId,
    parseRejectModalCustomId,
    acquireSubmissionSlot,
    releaseSubmissionSlot,
    resetPaymentStateForTests,
} = interactionCreateEvent._internals;

function setManualTrueMoneyEnv(t, { mode = 'manual', reviewChannel = '1500000000000000001', logChannel = '1500000000000000001', serviceHours = null } = {}) {
    const originals = {
        TRUEMONEY_MODE: process.env.TRUEMONEY_MODE,
        TRUEMONEY_REVIEW_CHANNEL: process.env.TRUEMONEY_REVIEW_CHANNEL,
        LOG_CHANNEL: process.env.LOG_CHANNEL,
        TRUEMONEY_SERVICE_HOURS: process.env.TRUEMONEY_SERVICE_HOURS,
    };

    if (mode === null) delete process.env.TRUEMONEY_MODE;
    else process.env.TRUEMONEY_MODE = mode;

    if (reviewChannel === null) delete process.env.TRUEMONEY_REVIEW_CHANNEL;
    else process.env.TRUEMONEY_REVIEW_CHANNEL = reviewChannel;

    if (logChannel === null) delete process.env.LOG_CHANNEL;
    else process.env.LOG_CHANNEL = logChannel;

    if (serviceHours === null) delete process.env.TRUEMONEY_SERVICE_HOURS;
    else process.env.TRUEMONEY_SERVICE_HOURS = serviceHours;

    t.after(() => {
        for (const [key, value] of Object.entries(originals)) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
        }
        resetPaymentStateForTests();
    });
}

test.after(async () => {
    await fs.rm(gankOrderStorePath, { force: true });
    await fs.rm(transactionAuditPath, { force: true });
});

test('รับเฉพาะลิงก์ HTTPS จาก gift.truemoney.com ที่มี voucher hash ถูกต้อง', () => {
    assert.equal(
        parseTrueMoneyLink('https://gift.truemoney.com/campaign/?v=AbCdEf123456'),
        'AbCdEf123456',
    );
    assert.equal(parseTrueMoneyLink('http://gift.truemoney.com/campaign/?v=AbCdEf123456'), null);
    assert.equal(parseTrueMoneyLink('https://evil.example/?next=https://gift.truemoney.com/campaign/?v=AbCdEf123456'), null);
    assert.equal(parseTrueMoneyLink('https://gift.truemoney.com/campaign/?v=short'), null);
    assert.equal(parseTrueMoneyLink('https://gift.truemoney.com/campaign/?v=AbCdEf123456&v=OtherHash99'), null);
});

test('กันผู้ใช้ส่งซองซ้อนกันและบังคับ cooldown ระหว่างส่ง', () => {
    resetPaymentStateForTests();
    const now = 100_000;
    assert.deepEqual(acquireSubmissionSlot('user-1', 'fp-1', now), { ok: true });
    assert.equal(acquireSubmissionSlot('user-1', 'fp-2', now).reason, 'user_busy');
    releaseSubmissionSlot('user-1');
    assert.equal(acquireSubmissionSlot('user-1', 'fp-2', now).reason, 'cooldown');
    assert.deepEqual(acquireSubmissionSlot('user-1', 'fp-2', now + 20_000), { ok: true });
    releaseSubmissionSlot('user-1');
});

test('ไม่เปิดโหมดซอง TrueMoney เมื่อไม่มีห้องตรวจซอง (fail closed)', (t) => {
    setManualTrueMoneyEnv(t, { mode: 'manual', reviewChannel: null, logChannel: null });
    assert.equal(getTrueMoneyMode(), null);
});

test('ปุ่มตัวละครสร้างรายการ Gank ที่ผูกกับ Discord user และยศเมื่อปิด TrueMoney', async () => {
    let reply;
    await interactionCreateEvent.execute({
        isButton: () => true,
        customId: 'buy_yuri',
        user: { id: 'discord-user-1', tag: 'tester#0001' },
        guildId: 'guild-1',
        reply: async value => { reply = value; },
    });

    assert.match(reply.content, /ยูริ — 12 บาท/);
    assert.match(reply.content, /OML-[A-Z0-9]{6}/);
    assert.equal(reply.flags, 64);
    assert.equal(reply.components[0].toJSON().components[0].url, 'https://ganknow.com/omelettt1101/tip');
});

test('ปุ่ม custom id รุ่นเดิมถูกเปลี่ยนไปสร้างรายการ Gank เมื่อปิด TrueMoney', async () => {
    let reply;
    await interactionCreateEvent.execute({
        isButton: () => true,
        customId: 'pay_truemoney:buy_yuri',
        user: { id: 'discord-user-2', tag: 'tester#0002' },
        guildId: 'guild-1',
        reply: async value => { reply = value; },
    });

    assert.match(reply.content, /OML-[A-Z0-9]{6}/);
    assert.equal(reply.components[0].toJSON().components[0].label, 'เปิดหน้าจ่ายเงิน Gank');
});

test('ปุ่มตัวละครให้เลือก Gank หรือซอง TrueMoney พร้อมแจ้งเวลาทำการ 18:00 น. – 24:00 น.', async (t) => {
    setManualTrueMoneyEnv(t, { mode: 'manual' });
    const reply = t.mock.fn();
    const showModal = t.mock.fn();
    const button = {
        isButton: () => true,
        user: { id: '1481857508229517323' },
        guildId: '1481857508229517000',
        reply,
        showModal,
    };

    await interactionCreateEvent.execute({ ...button, customId: 'buy_yuri' });
    const [menu] = reply.mock.calls[0].arguments;
    assert.match(menu.content, /18:00 น\. – 24:00 น\./);
    assert.deepEqual(menu.components[0].toJSON().components.map(component => component.custom_id), [
        'pay_gank:buy_yuri', 'pay_truemoney:buy_yuri',
    ]);
    const trueMoneyButton = menu.components[0].toJSON().components[1];
    assert.equal(trueMoneyButton.label, 'จ่ายด้วย TrueMoney');
    assert.equal(trueMoneyButton.emoji.name, '🟠');
    assert.equal(menu.flags, 64);
    assert.doesNotMatch(menu.content, /OML-/);

    await interactionCreateEvent.execute({ ...button, customId: 'pay_gank:buy_yuri' });
    assert.match(reply.mock.calls[1].arguments[0].content, /OML-[A-Z0-9]{6}/);

    await interactionCreateEvent.execute({ ...button, customId: 'pay_truemoney:buy_yuri' });
    const modal = showModal.mock.calls[0].arguments[0].toJSON();
    assert.equal(modal.custom_id, 'modal_yuri');
    assert.match(modal.title, /18:00-24:00/);
    assert.equal(modal.components[0].components[0].custom_id, 'truemoney_link');
});

test('ส่งลิงก์ซอง TrueMoney เข้าห้องแอดมิน แจ้งเวลาทำการ 18:00 น. – 24:00 น. และกันส่งซองซ้ำ', async (t) => {
    setManualTrueMoneyEnv(t, { mode: 'manual', reviewChannel: '1500000000000000099' });
    const buyerId = '1481857508229517323';
    const send = t.mock.fn(async () => ({ id: '1500000000000000555' }));
    const editReply = t.mock.fn();

    const makeSubmission = (userId = buyerId) => ({
        isButton: () => false,
        isModalSubmit: () => true,
        inGuild: () => true,
        customId: 'modal_yuri',
        guildId: '1481857508229517000',
        guild: {
            members: {
                fetch: async () => ({ roles: { add: async () => {} } }),
                fetchMe: async () => ({
                    permissions: { has: () => true },
                    roles: { highest: { comparePositionTo: () => 1 } },
                }),
            },
            roles: { fetch: async () => ({ managed: false }) },
        },
        client: {
            channels: {
                cache: new Map([['1500000000000000099', { isTextBased: () => true, send }]]),
                fetch: async () => ({ isTextBased: () => true, send }),
            },
        },
        user: { id: userId, tag: 'buyer#0001' },
        fields: { getTextInputValue: () => 'https://gift.truemoney.com/campaign/?v=AbCdEf123456' },
        deferReply: async () => {},
        editReply,
    });

    await interactionCreateEvent.execute(makeSubmission(buyerId));

    assert.equal(send.mock.callCount(), 1);
    const [reviewPayload] = send.mock.calls[0].arguments;
    const embed = reviewPayload.embeds[0].toJSON();
    assert.match(embed.title, /TM-[A-F0-9]{6}/);
    assert.equal(embed.fields.find(f => f.name === 'ลิงก์ซองอั่งเปา').value, 'https://gift.truemoney.com/campaign/?v=AbCdEf123456');

    const buttons = reviewPayload.components[0].toJSON().components;
    assert.equal(buttons[0].url, 'https://gift.truemoney.com/campaign/?v=AbCdEf123456');
    const approveParsed = parseReviewActionCustomId(buttons[1].custom_id);
    const rejectParsed = parseReviewActionCustomId(buttons[2].custom_id);
    assert.equal(approveParsed.action, 'approve');
    assert.equal(approveParsed.buyerUserId, buyerId);
    assert.equal(approveParsed.configKey, 'buy_yuri');
    assert.equal(rejectParsed.action, 'reject');

    const [buyerReply] = editReply.mock.calls[0].arguments;
    assert.match(buyerReply, /18:00 น\. – 24:00 น\./);
    assert.match(buyerReply, new RegExp(approveParsed.requestCode));

    // อีกบัญชีส่งลิงก์ซองเดิมซ้ำขณะรอตรวจ ต้องถูกปฏิเสธ
    await interactionCreateEvent.execute(makeSubmission('1481857508229517999'));
    assert.equal(send.mock.callCount(), 1);
    assert.match(editReply.mock.calls[1].arguments[0], /ถูกส่งเข้าระบบไปแล้ว/);
});

test('แอดมินกดอนุมัติแล้วมอบยศ แจ้ง DM ซ่อนลิงก์ และกันคนไม่ใช่แอดมินหรือกดซ้ำ', async (t) => {
    setManualTrueMoneyEnv(t, { mode: 'manual' });
    const buyerId = '1481857508229517323';
    const adminId = '1481857508229517001';
    const customId = `tma:A1B2C3:${buyerId}:buy_yuri`;

    const nonAdminReply = t.mock.fn();
    await interactionCreateEvent.execute({
        isButton: () => true,
        inGuild: () => true,
        customId,
        memberPermissions: { has: () => false },
        user: { id: buyerId, tag: 'buyer#0001' },
        reply: nonAdminReply,
    });
    assert.match(nonAdminReply.mock.calls[0].arguments[0].content, /เฉพาะแอดมิน/);

    const grantRole = t.mock.fn(async () => {});
    const sendDm = t.mock.fn(async () => {});
    const editMessage = t.mock.fn(async () => {});
    const editReply = t.mock.fn();
    const pendingMessage = {
        id: '1500000000000000555',
        embeds: [{
            fields: [
                { name: 'ผู้ซื้อ', value: `<@${buyerId}>`, inline: false },
                { name: 'สถานะ', value: '⏳ รอแอดมิน', inline: false },
                { name: 'ลิงก์ซองอั่งเปา', value: 'https://gift.truemoney.com/campaign/?v=AbCdEf123456', inline: false },
            ],
        }],
        components: [{
            components: [
                { customId, disabled: false },
            ],
        }],
        edit: editMessage,
    };

    await interactionCreateEvent.execute({
        isButton: () => true,
        inGuild: () => true,
        customId,
        channelId: '1500000000000000001',
        guildId: '1481857508229517000',
        memberPermissions: { has: () => true },
        user: { id: adminId, tag: 'admin#0001' },
        message: pendingMessage,
        guild: {
            members: {
                fetch: async () => ({ roles: { add: grantRole } }),
                fetchMe: async () => ({
                    permissions: { has: () => true },
                    roles: { highest: { comparePositionTo: () => 1 } },
                }),
            },
            roles: { fetch: async () => ({ id: '1489704389198217367', managed: false }) },
        },
        client: {
            users: { fetch: async () => ({ send: sendDm }) },
            channels: { cache: new Map(), fetch: async () => null },
        },
        deferReply: async () => {},
        editReply,
    });

    assert.equal(grantRole.mock.callCount(), 1);
    assert.equal(sendDm.mock.callCount(), 1);
    assert.match(sendDm.mock.calls[0].arguments[0], /TM-A1B2C3/);
    assert.match(sendDm.mock.calls[0].arguments[0], /ยูริ/);

    const [updatedCard] = editMessage.mock.calls[0].arguments;
    const updatedEmbed = updatedCard.embeds[0].toJSON();
    assert.equal(updatedEmbed.fields.find(f => f.name === 'ลิงก์ซองอั่งเปา').value, '🔒 ซ่อนลิงก์หลังดำเนินการเสร็จแล้ว');
    assert.equal(updatedCard.components[0].toJSON().components[0].disabled, true);
    assert.match(editReply.mock.calls[0].arguments[0], /มอบยศ/);

    // กดซ้ำบนข้อความที่ปุ่มถูกปิดแล้ว ต้องไม่ให้ยศซ้ำ
    const duplicateReply = t.mock.fn();
    await interactionCreateEvent.execute({
        isButton: () => true,
        inGuild: () => true,
        customId,
        memberPermissions: { has: () => true },
        user: { id: adminId, tag: 'admin#0001' },
        message: { components: [{ components: [{ customId: 'tm_done:A1B2C3', disabled: true }] }] },
        reply: duplicateReply,
    });
    assert.equal(grantRole.mock.callCount(), 1);
    assert.match(duplicateReply.mock.calls[0].arguments[0].content, /ดำเนินการไปแล้ว/);
});

test('แอดมินกดปฏิเสธและส่งเหตุผล อัปเดตการ์ด ซ่อนลิงก์ และแจ้งลูกค้าทาง DM', async (t) => {
    setManualTrueMoneyEnv(t, { mode: 'manual' });
    const buyerId = '1481857508229517323';
    const adminId = '1481857508229517001';
    const reviewMessageId = '1500000000000000777';

    const showModal = t.mock.fn();
    await interactionCreateEvent.execute({
        isButton: () => true,
        inGuild: () => true,
        customId: `tmr:D4E5F6:${buyerId}:buy_yuri`,
        memberPermissions: { has: () => true },
        user: { id: adminId, tag: 'admin#0001' },
        message: {
            id: reviewMessageId,
            components: [{ components: [{ customId: `tmr:D4E5F6:${buyerId}:buy_yuri`, disabled: false }] }],
        },
        showModal,
    });

    const rejectModal = showModal.mock.calls[0].arguments[0].toJSON();
    const parsedModal = parseRejectModalCustomId(rejectModal.custom_id);
    assert.equal(parsedModal.requestCode, 'TM-D4E5F6');
    assert.equal(parsedModal.reviewMessageId, reviewMessageId);

    const editMessage = t.mock.fn(async () => {});
    const sendDm = t.mock.fn(async () => {});
    const editReply = t.mock.fn();

    await interactionCreateEvent.execute({
        isButton: () => false,
        isModalSubmit: () => true,
        inGuild: () => true,
        customId: rejectModal.custom_id,
        channelId: '1500000000000000001',
        guildId: '1481857508229517000',
        memberPermissions: { has: () => true },
        user: { id: adminId, tag: 'admin#0001' },
        fields: { getTextInputValue: () => 'ยอดเงินในซองไม่ครบ 12 บาท' },
        channel: {
            messages: {
                fetch: async () => ({
                    id: reviewMessageId,
                    embeds: [{
                        fields: [
                            { name: 'สถานะ', value: '⏳ รอแอดมิน', inline: false },
                            { name: 'ลิงก์ซองอั่งเปา', value: 'https://gift.truemoney.com/campaign/?v=AbCdEf123456', inline: false },
                        ],
                    }],
                    components: [{ components: [{ customId: `tmr:D4E5F6:${buyerId}:buy_yuri`, disabled: false }] }],
                    edit: editMessage,
                }),
            },
        },
        client: {
            users: { fetch: async () => ({ send: sendDm }) },
            channels: { cache: new Map(), fetch: async () => null },
        },
        deferReply: async () => {},
        editReply,
    });

    assert.equal(editMessage.mock.callCount(), 1);
    const [updatedCard] = editMessage.mock.calls[0].arguments;
    const updatedEmbed = updatedCard.embeds[0].toJSON();
    assert.equal(updatedEmbed.fields.find(f => f.name === 'ลิงก์ซองอั่งเปา').value, '🔒 ซ่อนลิงก์หลังดำเนินการเสร็จแล้ว');
    assert.equal(updatedEmbed.fields.find(f => f.name === 'เหตุผลที่ปฏิเสธ').value, 'ยอดเงินในซองไม่ครบ 12 บาท');
    assert.equal(updatedCard.components[0].toJSON().components[0].disabled, true);

    assert.equal(sendDm.mock.callCount(), 1);
    assert.match(sendDm.mock.calls[0].arguments[0], /ยอดเงินในซองไม่ครบ 12 บาท/);
    assert.match(editReply.mock.calls[0].arguments[0], /ปฏิเสธรายการ/);
});
