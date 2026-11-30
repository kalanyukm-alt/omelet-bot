const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');

const gankOrderStorePath = path.join(os.tmpdir(), `shopomelet-gank-interaction-${process.pid}.json`);
process.env.GANK_ORDER_STORE_PATH = gankOrderStorePath;
process.env.GANK_STREAM_URL = 'https://stream.ganknow.com/00000000-0000-4000-8000-000000000001';
delete process.env.TRUEMONEY_MODE;

const interactionCreateEvent = require('../events/interactionCreate');
const {
    parseTrueMoneyLink,
    parseBahtToSatang,
    inspectVerifiedVoucher,
    inspectRedeemedVoucher,
    acquirePaymentSlot,
    releasePaymentSlot,
    resetPaymentStateForTests,
} = interactionCreateEvent._internals;

function verifyResponse({ amount = '20.00', member = 1, code = 'SUCCESS' } = {}) {
    return {
        status: { code },
        data: {
            voucher: {
                amount_baht: amount,
                member,
            },
        },
    };
}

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

test('แปลงเงินบาทเป็นสตางค์แบบจำนวนเต็มและปฏิเสธค่ากำกวม', () => {
    assert.equal(parseBahtToSatang('20'), 2_000);
    assert.equal(parseBahtToSatang('20.5'), 2_050);
    assert.equal(parseBahtToSatang('20.05'), 2_005);
    assert.equal(parseBahtToSatang('20abc'), null);
    assert.equal(parseBahtToSatang('NaN'), null);
    assert.equal(parseBahtToSatang('20.001'), null);
});

test('ซองคนเดียวที่ยอดถึงกำหนดผ่านการตรวจสอบ', () => {
    assert.deepEqual(inspectVerifiedVoucher(verifyResponse(), 2_000), {
        ok: true,
        amountSatang: 2_000,
        recipientCount: 1,
    });
});

test('ยอดต่ำกว่ากำหนดถูกปฏิเสธก่อน redeem', () => {
    assert.deepEqual(inspectVerifiedVoucher(verifyResponse({ amount: '9.99' }), 1_000), {
        ok: false,
        step: 'insufficient',
        amountSatang: 999,
    });
});

test('ซองหลายคนถูกปฏิเสธแม้ยอดรวมถึงราคา', () => {
    assert.deepEqual(inspectVerifiedVoucher(verifyResponse({ amount: '50.00', member: 5 }), 5_000), {
        ok: false,
        step: 'multi_recipient',
        recipientCount: 5,
    });
});

test('response ที่ไม่บอกจำนวนผู้รับถูกปฏิเสธแบบ fail closed', () => {
    const response = verifyResponse();
    delete response.data.voucher.member;
    assert.deepEqual(inspectVerifiedVoucher(response, 2_000), {
        ok: false,
        step: 'cannot_verify_recipient_count',
    });
});

test('ตรวจยอดที่ได้รับจาก redeem response อีกครั้ง', () => {
    const redeemResponse = {
        status: { code: 'SUCCESS' },
        data: { voucher: { redeemed_amount_baht: '9.00' } },
    };
    assert.deepEqual(inspectRedeemedVoucher(redeemResponse, 2_000, 1_000), {
        ok: false,
        step: 'redeemed_below_minimum',
        code: 'SUCCESS',
        amountSatang: 900,
    });
});

test('ถ้า redeem response ไม่มีจำนวนเงิน ใช้ยอด verify ได้เฉพาะ flow ซองคนเดียวที่ผ่านแล้ว', () => {
    assert.deepEqual(inspectRedeemedVoucher({ status: { code: 'SUCCESS' } }, 2_000, 2_000), {
        ok: true,
        code: 'SUCCESS',
        amountSatang: 2_000,
        amountSource: 'verified_single_recipient',
    });
});

test('กันผู้ใช้และ voucher เดิมทำงานซ้อนกัน', () => {
    resetPaymentStateForTests();
    const now = 100_000;
    assert.deepEqual(acquirePaymentSlot('user-1', 'voucher-1', now), { ok: true });
    assert.equal(acquirePaymentSlot('user-1', 'voucher-2', now).reason, 'user_busy');
    assert.equal(acquirePaymentSlot('user-2', 'voucher-1', now).reason, 'voucher_busy');
    releasePaymentSlot('user-1', 'voucher-1');
    assert.equal(acquirePaymentSlot('user-1', 'voucher-2', now).reason, 'cooldown');
});

test('จำกัดการตรวจซองพร้อมกันทั้งระบบไม่เกินสองงาน', () => {
    resetPaymentStateForTests();
    const now = 200_000;
    assert.deepEqual(acquirePaymentSlot('user-1', 'voucher-1', now), { ok: true });
    assert.deepEqual(acquirePaymentSlot('user-2', 'voucher-2', now), { ok: true });
    assert.equal(acquirePaymentSlot('user-3', 'voucher-3', now).reason, 'system_busy');
    releasePaymentSlot('user-1', 'voucher-1');
    releasePaymentSlot('user-2', 'voucher-2');
});

test.after(async () => {
    await fs.rm(gankOrderStorePath, { force: true });
});

test('ปุ่มตัวละครสร้างรายการ Gank ที่ผูกกับ Discord user และยศ', async () => {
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

test('ปุ่ม custom id รุ่นเดิมถูกเปลี่ยนไปสร้างรายการ Gank เช่นกัน', async () => {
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

function setTrueMoneyMode(t, mode) {
    const originalPhone = process.env.PHONE_NUMBER;
    const originalMode = process.env.TRUEMONEY_MODE;
    process.env.PHONE_NUMBER = '0000000000';
    process.env.TRUEMONEY_MODE = mode;
    t.after(() => {
        if (originalPhone === undefined) delete process.env.PHONE_NUMBER;
        else process.env.PHONE_NUMBER = originalPhone;
        if (originalMode === undefined) delete process.env.TRUEMONEY_MODE;
        else process.env.TRUEMONEY_MODE = originalMode;
    });
}

test('ปุ่มตัวละครให้เลือก Gank หรือซอง TrueMoney เมื่อเปิดรับทั้งสองช่องทาง', async (t) => {
    setTrueMoneyMode(t, 'auto');
    const reply = t.mock.fn();
    const showModal = t.mock.fn();
    const button = {
        isButton: () => true,
        user: { id: 'discord-user-with-choice' },
        guildId: 'guild-1',
        reply,
        showModal,
    };

    await interactionCreateEvent.execute({ ...button, customId: 'buy_yuri' });
    const [menu] = reply.mock.calls[0].arguments;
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
    assert.equal(modal.components[0].components[0].custom_id, 'truemoney_link');
});

test('โหมด verify ให้เฉพาะแอดมินตรวจซองและไม่เรียกรับเงิน', async (t) => {
    setTrueMoneyMode(t, 'verify');
    const verify = t.mock.fn(async () => ({ httpOk: true, httpStatus: 200, body: verifyResponse() }));
    const close = t.mock.fn(async () => {});
    const page = {
        setDefaultTimeout() {},
        setDefaultNavigationTimeout() {},
        goto: async () => ({ status: () => 200 }),
        evaluate: verify,
    };
    const launch = t.mock.method(chromium, 'launch', async () => ({
        newContext: async () => ({ newPage: async () => page }),
        close,
    }));
    const submission = {
        isButton: () => false,
        isModalSubmit: () => true,
        customId: 'modal_yuri',
        user: { id: 'true-money-test-admin' },
        fields: { getTextInputValue: () => 'https://gift.truemoney.com/campaign/?v=AbCdEf123456' },
        deferReply: t.mock.fn(),
        editReply: t.mock.fn(),
    };

    await interactionCreateEvent.execute({ ...submission, memberPermissions: { has: () => false } });
    assert.equal(launch.mock.callCount(), 0);
    assert.match(submission.editReply.mock.calls[0].arguments[0], /ยังไม่เปิดสำหรับคุณ/);

    await interactionCreateEvent.execute({ ...submission, memberPermissions: { has: () => true } });
    assert.equal(verify.mock.callCount(), 1);
    assert.match(verify.mock.calls[0].arguments[1].requestUrl, /\/verify\?/);
    assert.match(submission.editReply.mock.calls[1].arguments[0], /ตรวจซองคนเดียวได้สำเร็จ/);
    assert.equal(close.mock.callCount(), 1);
});

test('HTTP 403 หยุดก่อนรับซองและบันทึกขั้นที่ถูกปฏิเสธพร้อม Cloudflare Ray ID', async (t) => {
    setTrueMoneyMode(t, 'auto');
    for (const stage of ['campaign', 'verify']) {
        await t.test(stage, async (subtest) => {
            const cfRay = 'abcdef1234567890-BKK';
            const verifyRequest = subtest.mock.fn(async () => ({ httpOk: false, httpStatus: 403, body: null, cfRay }));
            const grantRole = subtest.mock.fn();
            const warn = subtest.mock.method(console, 'warn', () => {});
            subtest.mock.method(chromium, 'launch', async () => ({
                newContext: async () => ({
                    newPage: async () => ({
                        setDefaultTimeout() {},
                        setDefaultNavigationTimeout() {},
                        goto: async () => ({
                            status: () => stage === 'campaign' ? 403 : 200,
                            headers: () => ({ 'cf-ray': cfRay }),
                        }),
                        evaluate: verifyRequest,
                    }),
                }),
                close: async () => {},
            }));

            const editReply = subtest.mock.fn();
            await interactionCreateEvent.execute({
                isButton: () => false,
                isModalSubmit: () => true,
                inGuild: () => true,
                customId: 'modal_yuri',
                guildId: 'guild-1',
                guild: {
                    members: {
                        fetch: async () => ({ roles: { add: grantRole } }),
                        fetchMe: async () => ({ permissions: { has: () => true }, roles: { highest: { comparePositionTo: () => 1 } } }),
                    },
                    roles: { fetch: async () => ({ managed: false }) },
                },
                user: { id: `true-money-blocked-${stage}` },
                fields: { getTextInputValue: () => 'https://gift.truemoney.com/campaign/?v=AbCdEf123456' },
                deferReply: async () => {},
                editReply,
            });

            assert.equal(verifyRequest.mock.callCount(), stage === 'campaign' ? 0 : 1);
            if (stage === 'verify') assert.match(verifyRequest.mock.calls[0].arguments[1].requestUrl, /\/verify\?/);
            assert.equal(grantRole.mock.callCount(), 0);
            assert.equal(warn.mock.calls[0].arguments[0], `[TrueMoney] HTTP 403 (${stage}, CF-Ray ${cfRay}) — ยังไม่ได้รับซอง`);
            const [reply] = editReply.mock.calls[0].arguments;
            assert.match(reply, /HTTP 403.*ยังไม่ได้รับเงิน/);
        });
    }
});
