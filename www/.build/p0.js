/* ============================================================
   启源 · 主题变量
   本地存档 + 直连 LLM，无账号 / 无服务器 / 无市场
   ============================================================ */
'use strict';

const DB_KEY = 'qiyuan_rp_single_v1';

/* ---------------- 主题 ---------------- */
const THEMES = {
  paper: {
    id: 'paper', name: '纸月', desc: '居中卡片 · 暖金细线',
    displayMode: 'message', bubbleDisplayType: 'flat',
    bgOpacity: .22, bgColor: '#0e1114',
    console: { color: 'rgba(18,20,24,.62)', blur: 18, radius: 16, send: '#e8935a', text: '#f5f1e8', ph: 'rgba(245,241,232,.45)' },
    bubble: { color: 'rgba(10,13,12,.56)', radius: 24 },
    font: { size: 15.33, line: 1.75, color: '#f5f1e8', name: '#eece9d', family: 'system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif' },
    avatarRadius: 50,
    customCss: `
.msg{display:flex;flex-direction:column;align-items:center}
.msg-card{width:92%;margin:16px auto 0;padding:22px 20px 18px;position:relative;
  border:1px solid rgba(238,206,157,.2);box-shadow:0 18px 48px rgba(0,0,0,.35)}
.msg-card::before{content:"";position:absolute;top:10px;left:50%;width:44px;height:1px;transform:translateX(-50%);
  background:linear-gradient(90deg,transparent,#eece9d,transparent);opacity:.55;pointer-events:none}
.msg-avatar{width:66px;height:66px;margin:-54px auto 8px;border:1px solid rgba(238,206,157,.45);
  box-shadow:0 0 0 4px rgba(10,13,12,.9),0 8px 24px rgba(0,0,0,.35);font-size:24px}
.msg-name{display:flex;justify-content:center;align-items:center;margin:0 auto 12px;padding:0 16px 8px;
  width:max-content;max-width:100%;border-bottom:1px solid rgba(238,206,157,.25);
  font-family:"Songti SC","Noto Serif SC",serif;font-size:18px;letter-spacing:1px;color:var(--t-name-color)}
.msg.user .msg-card{width:86%;margin-left:auto;margin-right:0;border-color:rgba(255,255,255,.1)}
.msg.user .msg-card::before{display:none}
.msg.user .actions{justify-content:flex-end;width:86%;align-self:flex-end;margin-right:0}
.msg .actions{width:92%;align-self:center}
`
  },
  mist: {
    id: 'mist', name: '晨雾', desc: '左右气泡 · 冷调玻璃',
    displayMode: 'message', bubbleDisplayType: 'bubble',
    bgOpacity: .3, bgColor: '#0b1118',
    console: { color: 'rgba(22,28,36,.66)', blur: 20, radius: 14, send: '#7fb7d8', text: '#e8f0f5', ph: 'rgba(232,240,245,.4)' },
    bubble: { color: 'rgba(28,40,52,.78)', radius: 16 },
    font: { size: 15.33, line: 1.68, color: '#e8f0f5', name: '#9fc7dd', family: 'system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif' },
    avatarRadius: 50,
    customCss: `
.msg{display:block;position:relative;padding-left:52px;padding-right:12px}
.msg-card{max-width:100%;padding:10px 13px;min-height:24px}
.msg-avatar{position:absolute;left:-41px;top:30px;width:30px;height:30px;font-size:12px;margin:0}
.msg-name{font-size:12px;color:#8fa6b4;margin:0 0 3px 2px}
.msg.user{padding-left:18vw;padding-right:12px}
.msg.user .msg-avatar{display:none}
.msg.user .msg-name{display:none}
.msg.user .msg-card{margin-left:auto;background:rgba(58,86,110,.7);max-width:84%}
.msg.user .actions{justify-content:flex-end}
.msg .actions{padding-left:0;margin-left:0;max-width:100%}
`
  },
  novel: {
    id: 'novel', name: '视觉小说', desc: '全屏叙事 · 底部文本框',
    displayMode: 'novel', bubbleDisplayType: 'flat',
    bgOpacity: .55, bgColor: '#0a0a0d',
    console: { color: 'rgba(8,10,14,.74)', blur: 22, radius: 10, send: '#d8a45f', text: '#f2ede4', ph: 'rgba(242,237,228,.4)' },
    bubble: { color: 'rgba(8,10,14,.66)', radius: 14 },
    font: { size: 16, line: 1.8, color: '#f2ede4', name: '#d8a45f', family: '"Songti SC","Noto Serif SC",serif' },
    avatarRadius: 50,
    customCss: `
.msg{padding:0 16px;margin-top:10px}
.msg-card{min-height:44vh;display:flex;flex-direction:column;justify-content:flex-end;padding:24px 20px;
  border:0;border-radius:0;background:linear-gradient(to top,rgba(4,5,7,.94) 0%,rgba(4,5,7,.72) 45%,rgba(4,5,7,0) 88%);
  backdrop-filter:none;-webkit-backdrop-filter:none}
.msg-avatar{display:none}
.msg-name{font-family:var(--t-font-family),serif;font-size:18px;color:var(--t-name-color);text-align:left;
  margin:0 0 8px;letter-spacing:1px}
.msg-body{font-family:var(--t-font-family),serif;letter-spacing:.4px}
.msg.user{padding:0 42px}
.msg.user .msg-card{min-height:auto;background:rgba(20,24,30,.72);padding:10px 14px}
.msg.user .msg-name{display:none}
.msg .actions{padding-left:0}
`
  },
  sunny: {
    id: 'sunny', name: '晴窗', desc: '浅米卡片 · 暖棕细线',
    light: true,
    swatch: 'linear-gradient(135deg,#fff6e6,#e3ae72)', swatchInk: '#7a4b2a',
    displayMode: 'message', bubbleDisplayType: 'flat',
    bgOpacity: .55, bgColor: '#f5ecdc',
    bgCss: `radial-gradient(900px 620px at 16% 0%, #fff8e8 0%, transparent 58%),
radial-gradient(740px 520px at 88% 24%, #ffe5c4 0%, transparent 55%),
radial-gradient(620px 480px at 50% 100%, #f3d8b7 0%, transparent 62%),
linear-gradient(180deg, #fbf3e4 0%, #f2e3cc 55%, #ebd9bf 100%)`,
    console: { color: 'rgba(255,251,243,.88)', blur: 14, radius: 18, send: '#b85c2e', text: '#3a2c22', ph: 'rgba(90,69,54,.48)' },
    bubble: { color: 'rgba(255,252,245,.84)', radius: 22 },
    font: { size: 15.33, line: 1.75, color: '#342a22', name: '#8a4b25', family: 'system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif' },
    avatarRadius: 50,
    customCss: `
.msg{display:flex;flex-direction:column;align-items:center}
.msg-card{width:92%;margin:16px auto 0;padding:22px 20px 18px;position:relative;
  border:1px solid rgba(138,75,37,.22);box-shadow:0 14px 36px rgba(120,82,45,.14)}
.msg-card::before{content:"";position:absolute;top:10px;left:50%;width:44px;height:1px;transform:translateX(-50%);
  background:linear-gradient(90deg,transparent,#b85c2e,transparent);opacity:.5;pointer-events:none}
.msg-avatar{width:62px;height:62px;margin:-52px auto 8px;border:1px solid rgba(138,75,37,.35);
  background:radial-gradient(circle at 35% 30%,#f3d3a6,#c48852 62%,#7d4d2f);
  box-shadow:0 0 0 4px rgba(250,243,230,.95),0 6px 16px rgba(120,82,45,.22);font-size:22px}
.msg-name{display:flex;justify-content:center;align-items:center;margin:0 auto 12px;padding:0 16px 8px;
  width:max-content;max-width:100%;border-bottom:1px solid rgba(138,75,37,.22);
  font-family:"Songti SC","Noto Serif SC",serif;font-size:18px;letter-spacing:1px;color:var(--t-name-color)}
.msg.user .msg-card{width:86%;margin-left:auto;margin-right:0;background:rgba(239,201,161,.68);
  border-color:rgba(138,75,37,.18)}
.msg.user .msg-card::before{display:none}
.msg.user .actions{justify-content:flex-end;width:86%;align-self:flex-end;margin-right:0}
.msg .actions{width:92%;align-self:center}
`
  },
  apricot: {
    id: 'apricot', name: '杏暖', desc: '浅杏气泡 · 奶油桃粉',
    light: true,
    swatch: 'linear-gradient(135deg,#fff4e8,#f0a98c)', swatchInk: '#8c3d2c',
    displayMode: 'message', bubbleDisplayType: 'bubble',
    bgOpacity: .55, bgColor: '#f8e8dc',
    bgCss: `radial-gradient(840px 600px at 18% 4%, #fff9f0 0%, transparent 60%),
radial-gradient(720px 520px at 86% 26%, #ffd9c6 0%, transparent 56%),
radial-gradient(640px 520px at 48% 100%, #f4c8b2 0%, transparent 62%),
linear-gradient(180deg, #fff3e8 0%, #f7e2d3 55%, #efd2c1 100%)`,
    console: { color: 'rgba(255,251,246,.9)', blur: 14, radius: 18, send: '#c2553a', text: '#432b24', ph: 'rgba(103,70,60,.46)' },
    bubble: { color: 'rgba(255,252,248,.86)', radius: 18 },
    font: { size: 15.33, line: 1.7, color: '#3f2b26', name: '#9c4a38', family: 'system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif' },
    avatarRadius: 50,
    customCss: `
.msg{display:block;position:relative;padding-left:52px;padding-right:12px}
.msg-card{max-width:100%;padding:10px 13px;min-height:24px;border:1px solid rgba(156,74,56,.18);
  box-shadow:0 4px 14px rgba(156,90,70,.08)}
.msg-avatar{position:absolute;left:-41px;top:30px;width:30px;height:30px;font-size:12px;margin:0;
  background:radial-gradient(circle at 35% 30%,#f7d6c3,#d4896f 62%,#9c513c)}
.msg-name{font-size:12.5px;color:var(--t-name-color);margin:0 0 3px 2px}
.msg.user{padding-left:18vw;padding-right:12px}
.msg.user .msg-avatar{display:none}
.msg.user .msg-name{display:none}
.msg.user .msg-card{margin-left:auto;background:rgba(246,201,181,.72);max-width:84%;
  border-color:rgba(156,74,56,.2)}
.msg.user .actions{justify-content:flex-end}
.msg .actions{padding-left:0;margin-left:0;max-width:100%}
`
  },
  tea: {
    id: 'tea', name: '茶烟', desc: '暖褐书页 · 全屏叙事',
    light: true,
    swatch: 'linear-gradient(135deg,#f6ead7,#b8895c)', swatchInk: '#5c3a20',
    displayMode: 'novel', bubbleDisplayType: 'flat',
    bgOpacity: .55, bgColor: '#efe2ce',
    bgCss: `radial-gradient(820px 560px at 22% 8%, #fff7e7 0%, transparent 60%),
radial-gradient(700px 520px at 82% 34%, #e8cda3 0%, transparent 58%),
linear-gradient(180deg, #f7ecd9 0%, #ecdbc2 58%, #e4d0b3 100%)`,
    console: { color: 'rgba(255,250,240,.9)', blur: 16, radius: 14, send: '#8a5a32', text: '#3b2d20', ph: 'rgba(94,72,52,.47)' },
    bubble: { color: 'rgba(255,251,243,.88)', radius: 16 },
    font: { size: 16, line: 1.85, color: '#34281e', name: '#7a4a25', family: '"Songti SC","Noto Serif SC",serif' },
    avatarRadius: 50,
    customCss: `
.msg{padding:0 16px;margin-top:10px}
.msg-card{min-height:44vh;display:flex;flex-direction:column;justify-content:flex-end;padding:24px 20px;
  border:0;border-radius:0;background:linear-gradient(to top,rgba(250,240,224,.97) 0%,rgba(250,240,224,.88) 42%,rgba(250,240,224,0) 86%);
  box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none}
.msg-avatar{display:none}
.msg-name{font-family:var(--t-font-family),serif;font-size:18px;color:var(--t-name-color);text-align:left;
  margin:0 0 8px;letter-spacing:1px}
.msg-body{font-family:var(--t-font-family),serif;letter-spacing:.4px}
.msg.user{padding:0 42px}
.msg.user .msg-card{min-height:auto;background:rgba(233,208,172,.72);border:1px solid rgba(122,74,37,.18);
  padding:10px 14px;border-radius:14px}
.msg.user .msg-name{display:none}
.msg .actions{padding-left:0}
`
  }
};
