
/* ============================================================
   四、Agent 管线 · 时间线 · 自主行为 · 记忆巩固
   ============================================================ */
const MAX_SCENE_REACTIONS = 6;
let generating = false;
let currentAbort = null;

/* 位置块是机器元数据：解析要宽容，输出要彻底清洗。
   注意：正则全部写成字面量，避免在 loadDB() 阶段引用尚未初始化的 const。 */
function stripMetaBlocks(text) {
  let t = String(text == null ? '' : text);
  if (!t) return t;
  t = t.replace(/[<＜《]{2,4}\s*LOCATION\s*[>＞》]{2,4}[\s\S]*?[<＜《]{2,4}\s*END\s*[>＞》]{2,4}/gi, '');
  if (/[<＜《]{2,4}\s*LOCATION\s*[>＞》]{2,4}/i.test(t)) {
    const out = [];
    let meta = false;
    for (const line of t.split('\n')) {
      if (/[<＜《]{2,4}\s*LOCATION\s*[>＞》]{2,4}/i.test(line)) {
        meta = true;
        const rest = line
          .replace(/[<＜《]{2,4}\s*LOCATION\s*[>＞》]{2,4}/gi, '')
          .replace(/[<＜《]{2,4}\s*END\s*[>＞》]{2,4}/gi, '');
        if (rest.trim() && !/moved|location|位置|移动/i.test(rest)) out.push(rest.trim());
        continue;
      }
      if (meta) {
        if (/moved\s*[:：]|location\s*[:：]|^\s*(位置|是否移动)\s*[:：]/i.test(line)) continue;
        if (!line.trim()) { meta = false; continue; }
        meta = false;
      }
      out.push(line);
    }
    t = out.join('\n');
  }
  // Markdown 代码块里的位置 / 状态元数据一并剥离。
  t = t.replace(/```[a-zA-Z0-9_-]*[ \t]*\r?\n?[\s\S]*?```/g,
    block => /["']?(?:moved|location|移动|位置)["']?\s*[:：]|角色状态|当前情境|位置块/i.test(block) ? '' : block);
  // 内联 JSON 元数据（含中文键）。
  t = t.replace(/\{[^{}]*["']?(?:moved|location|移动|位置)["']?\s*:[^{}]*\}/gi, '');
  // “位置块：”标签行（兼容加粗、列表、标题等 Markdown 包裹）。
  t = t.replace(/^[ \t]*(?:[-*•]\s*)?(?:#{1,6}\s*)?(?:\*\*|__)?\s*(?:位置块|位置信息|位置坐标|location\s*block)\s*(?:[:：]\s*)?(?:\*\*|__)?\s*(?:[:：])?.*$/gim, '');
  t = t.replace(/^[ \t]*["']?(?:moved|location)["']?\s*[:：].*$/gim, '');
  t = t.replace(/[<＜《]{2,4}\s*(?:LOCATION|END)\s*[>＞》]{2,4}/gi, '');
  t = t.replace(/[<＜《]{1,4}\s*(?:L|LO|LOC|LOCA|LOCAT|LOCATI|LOCATIO)\s*[>＞》]{0,4}$/i, '');
  return t.replace(/\n{3,}/g, '\n\n').trim();
}
function maskStream(text) { return stripMetaBlocks(text); }

function parseLocationBlock(text) {
  const raw = String(text == null ? '' : text);
  let body = '';
  const at = raw.search(/[<＜《]{2,4}\s*LOCATION\s*[>＞》]{2,4}/i);
  if (at >= 0) {
    const rest = raw.slice(at).replace(/[<＜《]{2,4}\s*LOCATION\s*[>＞》]{2,4}/i, '');
    const tail = rest.search(/[<＜《]{2,4}\s*END\s*[>＞》]{2,4}/i);
    body = tail >= 0 ? rest.slice(0, tail) : rest.split('\n').slice(0, 8).join('\n');
  } else {
    // 模型偶尔不遵守 <<<LOCATION>>>，把位置块写成 Markdown 代码块或 JSON；宽容解析最后一块元数据。
    const candidates = [];
    for (const f of raw.matchAll(/```[a-zA-Z0-9_-]*[ \t]*\r?\n?([\s\S]*?)```/g)) candidates.push(f[1]);
    const tail = raw.slice(-600);
    if (/["']?(?:moved|location|移动|位置)["']?\s*[:：]/i.test(tail)) candidates.push(tail);
    const meta = [...candidates].reverse().find(x => /["']?(?:moved|location|移动|位置)["']?\s*[:：]/i.test(x));
    if (!meta) return { text: stripMetaBlocks(raw), moved: false, location: '', found: false };
    const start = meta.search(/["']?(?:moved|location|移动|位置)["']?\s*[:：]/i);
    body = meta.slice(Math.max(0, start - 2));
  }
  const mv = body.match(/["']?(?:moved|移动|是否移动)["']?\s*[:：]\s*["“]?(true|false|是|否|1|0|yes|no)/i);
  const moved = !!mv && /^(?:true|是|1|yes)$/i.test(mv[1]);
  let loc = '';
  let m = body.match(/["']?(?:location|位置|地点)["']?\s*[:：]\s*["“「']([^"”」'\n,]*)["”」']/i);
  if (m) loc = m[1];
  if (!loc) { m = body.match(/["']?(?:location|位置|地点)["']?\s*[:：]\s*([^,}\]\n；;]+)/i); if (m) loc = m[1]; }
  loc = String(loc || '').replace(/^[\s"'“”「」]+|[\s"'“”「」]+$/g, '');
  if (/[➡→]|->|=>/.test(loc)) loc = loc.split(/[➡→]|->|=>/).pop();
  loc = normalizeLocation(loc);
  return { text: stripMetaBlocks(raw), moved, location: loc, found: true };
}
// 自主行为输出专用清洗：去掉模型偶发输出的角色状态 / 当前情境 / JSON 代码块，只保留叙事正文。
function sanitizeAutonomousText(text) {
  let t = String(text == null ? '' : text);
  if (!t) return '';
  t = stripMetaBlocks(t);
  // 自主行为是后台记录：任何代码块都不是叙事，全部剥离。
  t = t.replace(/```[\s\S]*?```/g, '\n');
  const cleanLabel = line => String(line || '')
    .replace(/\*\*|__/g, '')
    .replace(/^[ \t]*(?:[-*•]\s+)?(?:#{1,6}\s*)?/, '')
    .trim();
  const metaRe = /^(?:角色状态|当前状态|状态|当前情境|情境|角色位置|当前位置|位置块|位置信息|位置坐标|location\s*block|moved|location)\s*(?:[:：]\s*.*|[:：])?$/i;
  const out = [];
  let skip = false;
  for (const raw of t.split('\n')) {
    const trimmed = raw.trim();
    const label = cleanLabel(raw);
    if (!trimmed) { skip = false; out.push(''); continue; }
    const act = label.match(/^(?:角色行动描述|角色行动|行动描述|行动过程)\s*(?:[:：]\s*(.*))?$/);
    if (act) {
      skip = false;
      if (act[1] && act[1].trim()) out.push(act[1].trim());
      continue;
    }
    if (metaRe.test(label)) {
      // 标签带行内内容时只丢这一行；标签独占一行时，后续内容直到空行都视为该元数据。
      skip = !/[:：]\s*\S/.test(label);
      continue;
    }
    if (skip) continue;
    if (/^[\[\]{}]/.test(trimmed) || /^["']?(?:moved|location|移动|位置|角色状态|当前情境)["']?\s*[:：]/i.test(label)) continue;
    out.push(raw);
  }
  t = out.join('\n');
  t = stripMetaBlocks(t);
  return t.replace(/\n{3,}/g, '\n\n').trim();
}
/* ---------------- 位置校正 / 世界治理 ---------------- */
const LOC_ANCHORS = /(域|州|府|郡|县|城|镇|村|街|巷|路|山|岭|谷|河|江|湖|海|岛|港|渡|关|寺|观|宫|殿|楼|堂|院|房|屋|店|铺|栈|驿|寨|庄|营|舱|站|区|层|间|门|桥|塔|井|场|馆|室|廊|庭|园|京|都|邑|堡|屯|集|镇)/g;
function normalizeLocation(loc) {
  return String(loc == null ? '' : loc)
    .replace(/[\uFE0F\u200D\u20E3]/g, '')
    .replace(/[➡→]|->|=>/g, '/')
    .replace(/\s+/g, ' ')
    .replace(/^[\s，。；;：:\-\/]+|[\s，。；;：:\-\/]+$/g, '')
    .slice(0, 80);
}
function locationIncomplete(s, loc) {
  const t = normalizeLocation(loc);
  if (!t || isPlaceholderLocation(s, t)) return true;
  if (t.length < 2) return true;
  if (/^(这里|那里|附近|外面|里面|远处|某处|原地|屋内|门外|楼上|楼下)$/.test(t)) return true;
  // 只有楼层/房间、没有场所名的短地址视为不完整（如「二楼」「三楼走廊」）
  if (/^([一二三四五六七八九十百\d]+)(楼|层)(走廊)?(东|西|南|北|头)?$/.test(t)) return true;
  return false;
}
async function completeLocation(s, loc, hint, baseLoc) {
  if (!hasLLM('tiandao', s)) return '';
  try {
    const res = await llmChat([
      { role: 'system', content: `你是天道系统的位置校正器。把给出的地点补全为符合「${locationSchema(s)}」的完整地理层级，只输出 JSON：{"location":"完整地点"}` },
      { role: 'user', content: `世界：${s.world.name}\n当前时间：${s.instance.currentTime}\n角色当前位置：${baseLoc || s.player.currentLocation || '未知'}\n待补全地点：${loc}\n上下文：${clampText(hint || '', 300)}` }
    ], { kind: 'tiandao', story: s, maxTokens: 120, temperature: 0.2, stream: false });
    const j = extractJSON(res.text);
    const out = normalizeLocation(j && j.location);
    return locationIncomplete(s, out) ? '' : out;
  } catch (e) { return ''; }
}
async function resolveLocation(s, loc, hint, allowComplete, baseLoc) {
  const t = normalizeLocation(loc);
  if (!t || isPlaceholderLocation(s, t)) return '';
  if (!locationIncomplete(s, t)) return t;
  if (allowComplete) {
    const c = await completeLocation(s, t, hint, baseLoc);
    if (c) return c;
  }
  return '';
}

/* ---------------- 行动里的移动意图 ---------------- */
const MOVE_VERB = /(去|到|往|走向|走进|进入|回到|返回|离开|出门|上楼|下楼|赶到|赶来|直奔|前往|抵达|到达|踏进|步入|穿过|进城|回城|来到|钻进|爬上|走下)/;
const PLACE_HINT = /(城|镇|村|店|楼|院|堂|馆|铺|栈|驿|街|巷|路|山|河|江|湖|海|府|宫|寺|观|关|渡|港|门|房|屋|厅|间|室|庭|园|寨|营|林|洞|塔|桥|码头|集市|客栈)/;
function looksLikeMove(text) { return MOVE_VERB.test(String(text || '')); }
function hasPlaceHint(text) { return PLACE_HINT.test(String(text || '')); }

/* 用一次极小的调用把“我要去某处”解析成完整地点，先于人设与叙事执行 */
async function inferMove(s, hint, actionText) {
  if (!hasLLM('tiandao', s)) return '';
  try {
    const res = await llmChat([
      { role: 'system', content: `你是行动解析器。判断玩家这一句是否让角色真的离开当前位置，并给出最终所在地点。只输出 JSON：{"moved":true|false,"location":"完整地理层级"}。以下情况 moved 必须为 false：只是想法、回忆、比喻（如“想到城里”）、原地转身、看向某处、询问方位、打算但还没动身；**谈论、询问或转述第三人（NPC）的去向**（如“我记得A今天去了南京”“A是不是去了南京”）也一律为 false，除非玩家本人同时明确表示要动身。不确定去哪时不要移动。地点层级：${locationSchema(s)}` },
      { role: 'user', content: `世界：${s.world.name}\n当前位置：${s.player.currentLocation || '未知'}\n世界时间：${s.instance.currentTime}\n玩家行动：「${actionText}」${hint ? `\n本回合叙事：${clampText(hint, 400)}` : ''}` }
    ], { kind: 'tiandao', story: s, maxTokens: 120, temperature: 0.15, stream: false });
    const j = extractJSON(res.text) || {};
    if (!j.moved) return '';
    const loc = normalizeLocation(String(j.location || '').split(/[➡→]|->/).pop());
    if (!loc || isPlaceholderLocation(s, loc) || locationIncomplete(s, loc)) return '';
    return loc === s.player.currentLocation ? '' : loc;
  } catch (e) { return ''; }
}

/* 玩家只是在回忆 / 询问 / 转述第三人的去向时，不能据此移动玩家或 NPC。 */
function isLocationClaim(s, text) {
  const t = String(text || '');
  // 玩家本人明确动身时优先算移动：即使句尾在提问、句中出现 NPC 名字，也不当作“关于他人的位置陈述”。
  const selfMove = /我(?:们)?(?!\s*(?:记得|想起|听说|据说|回忆|印象中|好像|似乎))[^。；！？]{0,12}(?:去|到|往|回|走|进|离开|出门|前往|赶|动身|出发|上楼|下楼|踏上|走进|走向)/
    .test(t)
    || /(?:^|[，,。；;])\s*(?:往|朝|向)[^，。；！？]{0,10}(?:走|去|行|迈|踏|上|下)/.test(t)
    || /(?:上楼|下楼|走进|踏入|动身|出发|起身离开)/.test(t);
  if (selfMove) return false;
  const namesNPC = (s.npcs || []).some(n => n && n.name && t.includes(n.name));
  const locClaim = /(不在家|没在家|不在屋里|不在房中|不在房里|不在客栈|不在这里|不在此处|不在场|不在|没在|出去了|出门了|离开了|走了|还没回来|没回来|没有回来|回家|回来了|在家|在屋里|在这里|就在|去了|去了哪)/.test(t);
  const claim = /(记得|想起|听说|据说|回忆|印象中|是不是|在哪|去了哪|去过哪)/.test(t)
    || (namesNPC && locClaim)
    || ((/[？?]\s*$/.test(t) || /(吗|呢)\s*[。！!]?\s*$/.test(t)) && namesNPC);
  return claim;
}
/** NPC 是否在自己的动作里真的离开了原处；只靠玩家话术带出的位置一律丢弃。 */
const NPC_MOVE_IN_ACTION = /(起身|离开|走出|走到|出了|回到|返回|退开|转身|动身|赶去|赶往|奔向|跑|上楼|下楼|进门|出门|跨过|穿过|钻进|跃|翻|踏出|踏进|推门|朝.{0,6}(?:走|去|奔))/;
function sanitizeReactionLocation(s, npc, r, actionText) {
  if (!r) return false;
  if (!r.location) { r.moved = false; return false; }
  if (!r.moved) { r.location = ''; return false; }
  // 反应里没有任何离开/移动动作，却给出新位置：判定为被玩家的话带偏，保留原位。
  if (!NPC_MOVE_IN_ACTION.test(String(r.action || ''))) {
    if (dbgEnabled()) {
      dbgLog({
        type: 'loc_guard', storyId: s.id, npc: npc && npc.name,
        from: npc && npc.currentLocation, rejected: r.location, action: dbgRedact(actionText, 120)
      });
    }
    r.location = '';
    r.moved = false;
    return true;
  }
  // 位置来自玩家话术、而 NPC 自己的动作没有提到该地点：同样丢弃。
  const segs = String(r.location).split(/[\/\\>》→·]/).filter(Boolean);
  const supported = String(r.action || '').includes(String(r.location))
    || segs.some(x => x.length >= 2 && String(r.action || '').includes(x));
  const fromPlayer = segs.some(x => x.length >= 2 && String(actionText || '').includes(x));
  // 玩家直接差遣（「你去后院看看」）不算错误陈述。
  const directed = /(你|您)(?:先|就|快|赶紧|马上|现在|也)?[^。！？!?]{0,2}(?:去|到|往|回|走|进|离开|出门|前往|赶)/.test(String(actionText || ''));
  if (fromPlayer && !supported && !directed) {
    if (dbgEnabled()) {
      dbgLog({
        type: 'loc_guard', storyId: s.id, npc: npc && npc.name,
        from: npc && npc.currentLocation, rejected: r.location, action: dbgRedact(actionText, 120)
      });
    }
    r.location = '';
    r.moved = false;
    return true;
  }
  return false;
}

/* ---------------- 玩家错误位置描述的叙事防线 ----------------
   玩家在行动里说“某 NPC 不在家 / 已经出门 / 就在这里”等，只是玩家的认知或试探。
   权威事实是角色位置表：生成后若叙事把错误说法当成事实，先让模型校正；失败则移除冲突句并补一句纠正。 */
function locationConflictHits(narrative, conflicts) {
  const list = Array.isArray(conflicts) ? conflicts : [];
  if (!list.length) return [];
  const sentences = String(narrative || '').match(/[^。！？!?\n]+[。！？!?]?/g) || [];
  const hits = [];
  for (const sentence of sentences) {
    let hit = false;
    const clauses = sentence.split(/[，,；;]/);
    for (const c of list) {
      const name = String(c.name || '');
      if (!name) continue;
      const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      for (const clause of clauses) {
        if (clause.includes(name)) {
          if (c.present) {
            const negated = /(?:并没有|并未|没有|并非|不是|未曾|不曾)(?:离开|出门|出去|外出|走|不在|离去)/.test(clause);
            const away = new RegExp(esc + '[^。！？!?\\n]{0,14}(?:不在家|没在家|不在屋|不在房|不在店|不在客栈|不在这里|不在此处|不在场|不在|没在|已经?出门|出门了|已经?出去|出去了|外出|已?离开|离开了|走了|没回来|没有回来|不见了)').test(clause);
            const confirmedAway = /(?:果然|果真)[^，。！？!?\\n]{0,6}(?:不在|没在|出门|出去|离开|走了|没回来|没人)/.test(clause);
            if ((away || confirmedAway) && !negated) hit = true;
          } else {
            const presentAct = new RegExp(esc + '[^。！？!?\\n]{0,12}(?:说|道|笑|点头|摇头|开口|回答|应声|出现|站在|坐在|走到|走进|推门|抬头|看过来|伸手|递|迎)').test(clause);
            const presentSay = new RegExp(esc + '[^。！？!?\\n]{0,10}(?:就在这里|就在此处|就在眼前|就在这儿|就在屋里|就在店里|果然在|果然在这里|已经到了|赶到了|在此处)').test(clause);
            const absentContext = /(没有|没|未|不见|不在|并未|并未曾)/.test(clause);
            if ((presentAct || presentSay) && !absentContext) hit = true;
          }
        } else if (c.present) {
          const empty = /(空无一人|空荡荡|不见人影|不见一个人|没有半个人影|只有你(?:一)?人|只剩你(?:一)?人|屋里没人|家中无人|一个人也没有)/.test(clause);
          const emptyNeg = /(?:并非|不是|并不|并未|绝非|不是真的)[^，。！？!?\\n]{0,4}(?:空无一人|空荡荡|不见人影|不见一个人|没有半个人影|只有你(?:一)?人|只剩你(?:一)?人|屋里没人|家中无人|一个人也没有)/.test(clause);
          if (empty && !emptyNeg) hit = true;
        }
      }
    }
    if (hit) hits.push(sentence.trim());
  }
  return hits;
}
function fallbackLocationRewrite(narrative, conflicts) {
  const hitSet = new Set(locationConflictHits(narrative, conflicts));
  const sentences = String(narrative || '').match(/[^。！？!?\n]+[。！？!?]?/g) || [];
  let kept = sentences.filter(x => !hitSet.has(x.trim())).join('').trim();
  const fixes = conflicts.map(c => c.present
    ? `${c.name}并未离开，仍在${c.actual}。`
    : `${c.name}此刻并不在这里。`);
  kept = [kept, fixes.join('')].filter(Boolean).join('\n\n');
  return kept.trim();
}
async function guardLocationClaims(s, narrative, actionText, conflicts) {
  const list = Array.isArray(conflicts) ? conflicts : [];
  if (!list.length) return narrative;
  const hits = locationConflictHits(narrative, list);
  if (!hits.length) return narrative;
  let out = '';
  let action = 'fallback';
  if (hasLLM('tiandao', s)) {
    try {
      const facts = list.map(c => c.present
        ? `- ${c.name}：实际位于「${c.actual}」，此刻与玩家同处当前场景、并未离开；玩家却称其「${c.claim}」。必须让${c.name}继续留在当前场景，并由其本人或在场者自然纠正玩家，不得写成不在场 / 已出门 / 没出现。`
        : `- ${c.name}：实际位于「${c.actual}」，此刻不在当前场景；玩家却称其「${c.claim}」。不得让${c.name}出现、发声或隔空回应，可由在场者纠正玩家。`).join('\n');
      const res = await llmChat([
        { role: 'system', content: `你是叙事位置一致性校正器。下面叙事把玩家对角色位置 / 是否在家的错误说法当成了事实，违背权威角色位置表。
只输出修正后的完整叙事正文，不要解释、不要 JSON、不要位置块、不要标题。
权威事实与要求：
${facts}
要求：
1. 保留未冲突的情节、氛围与段落，只改写冲突部分。
2. 实际在场的角色必须仍在当前场景并正常参与，可自然纠正玩家；不得用旁白确认玩家的错误前提。
3. 实际不在场的角色不得出现在当前场景、不得隔空回应，也不得“刚巧赶到”。
4. 不得改变任何角色的实际位置，不引入新的秘密或未来信息。` },
        { role: 'user', content: `玩家行动（其中的位置说法可能是错的，只用于理解场景）：${clampText(actionText, 500)}\n\n原叙事：\n${narrative}` }
      ], { kind: 'tiandao', story: s, maxTokens: Math.min(2000, Math.max(800, Math.ceil(String(narrative || '').length * 1.6))), temperature: 0.35, stream: false });
      const parsed = parseLocationBlock(res && res.text || '');
      const cand = String(parsed.text || '').trim();
      if (cand && !locationConflictHits(cand, list).length) { out = cand; action = 'rewrite'; }
    } catch (e) { }
  }
  if (!out) {
    out = fallbackLocationRewrite(narrative, list);
    action = 'strip';
  }
  if (!out) out = narrative;
  if (typeof dbgEnabled === 'function' && dbgEnabled()) {
    dbgLog({ type: 'loc_claim_guard', storyId: s.id, action, hits: hits.slice(0, 4), conflicts: list.map(c => ({ name: c.name, actual: c.actual, present: c.present, claim: c.claim })) });
  }
  return out;
}

/* ---------------- 玩家点名的人必须在场 ---------------- */
function addressedNames(s, text) {
  const t = String(text || '');
  return (s.npcs || []).filter(n => n.name && t.includes(n.name));
}
/* 玩家点名的已建档 NPC：只返回确实已在玩家所在地的角色，绝不因被提及而传送。 */
function ensureAddressedNPCs(s, text) {
  const here = s.player.currentLocation || '';
  if (!here) return [];
  return addressedNames(s, text).filter(n =>
    n.currentLocation && !isPlaceholderLocation(s, n.currentLocation) && sameLocation(n.currentLocation, here));
}

/* ---------------- 世界法则一致性 ----------------
   天道只裁决「是否违反世界设定」，不引用现实世界的法律、伦理或平台规则。
   因此这里不做内容拦截，只在「古代 / 仙侠类世界出现现代事物」时追加世界内的观感提示。 */
const PRE_MODERN_WORLD = /古代|仙侠|武侠|历史|古风/;
const MODERN_TERMS = /手机|电脑|网络|互联网|汽车|飞机|电视|视频|直播|电梯|电灯|电话|枪械/;
function worldMismatch(s, text) {
  if (!s || !s.world) return false;
  if (!PRE_MODERN_WORLD.test(String(s.world.category || ''))) return false;
  return MODERN_TERMS.test(String(text || ''));
}
function governNarrative(s, text) {
  const raw = String(text || '');
  if (!raw) return raw;
  if (!worldMismatch(s, raw)) return raw;
  return raw + '\n\n（这句话在周围人听来格外突兀，几道视线悄悄落在你身上。）';
}
function updateStreaming(s, msg, full) {
  msg.text = full;
  const el = document.getElementById('body-' + msg.id);
  if (el) {
    el.innerHTML = paragraphs(maskStream(full)) + '<span class="cursor"></span>';
    scrollToBottom();
  }
}
function finishMessage(s, msg, text) {
  msg.text = String(text || '').trim();
  delete msg.pending;
  s.updatedAt = nowTs();
  const el = document.getElementById('body-' + msg.id);
  if (el) el.innerHTML = paragraphs(msg.text);
}
function setGenerating(v) {
  generating = v;
  const comp = $('#composer'); if (comp) comp.classList.toggle('generating', v);
  const round = $('#sendRound'); if (round) round.classList.toggle('stop', v);
  const icon = $('#sendIcon');
  if (icon) icon.innerHTML = v
    ? '<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none"/>'
    : '<path d="M12 19V5M6 11l6-6 6 6"/>';
  const input = $('#input');
  if (input) {
    const has = !!activeStory();
    input.disabled = !has;
    input.placeholder = !has ? '先创建一个世界' : (v ? '正在书写…（点右侧停止）' : '你要做什么？');
  }
  const bs = $('#btnSend'); if (bs) bs.disabled = !activeStory();
  renderQuick();
}
function stopGeneration() {
  if (!generating) return;
  const id = window.__nativeActive;
  if (id && window.__llmPending && window.__llmPending[id]) {
    const p = window.__llmPending[id];
    try { p.reject(new Error('aborted')); } catch (e) { }
    delete window.__llmPending[id];
  }
  if (window.AndroidLLM && window.AndroidLLM.cancelAll) { try { AndroidLLM.cancelAll(); } catch (e) { } }
  window.__nativeActive = null;
  if (currentAbort) { try { currentAbort.abort(); } catch (e) { } }
  toast('已停止生成');
}

function frozenToast() { toast('该世界处于冻结状态，暂时不可互动！', false); }
function canInteract(s) {
  if (!s) return false;
  if (s.instance.timeStatus !== 'running') { frozenToast(); return false; }
  return true;
}
function hasAnyLLM(s) { return hasLLM('tiandao', s); }

/* ---------------- 单条 NPC 推理 ---------------- */
async function inferNPC(s, npc, actionText, peerReactions) {
  const sys = npcSystemPrompt(s, npc, actionText, peerReactions);
  if (!hasLLM('character', s)) {
    return {
      id: npc.id, name: npc.name,
      thought: '先看看他究竟想做什么。',
      speech: '', action: `${npc.name}没有立刻接话，只把手边的动作放慢了半拍。`,
      environment: '', moved: false, location: ''
    };
  }
  let lastErr = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await llmChat([
        { role: 'system', content: sys },
        { role: 'user', content: `请以 ${npc.name} 的身份回应玩家的行动，只输出 JSON。` }
      ], { kind: 'character', story: s, maxTokens: 520, temperature: attempt ? 0.6 : 0.82, stream: false });
      const j = extractJSON(res.text);
      if (!j || typeof j !== 'object') throw new Error('bad json');
      return {
        id: npc.id, name: npc.name,
        thought: String(j.thought || ''), speech: String(j.speech || ''),
        action: String(j.action || ''), environment: String(j.environment || ''),
        moved: !!j.moved, location: String(j.location || '')
      };
    } catch (e) {
      if (/aborted|abort/i.test(String((e && e.message) || e))) throw e;
      lastErr = String((e && e.message) || e);
      if (dbgEnabled()) dbgLog({ type: 'npc_error', storyId: s.id, npc: npc.name, attempt: attempt + 1, err: dbgRedact(lastErr, 160) });
    }
  }
  if (dbgEnabled()) dbgLog({ type: 'npc_fallback', storyId: s.id, npc: npc.name, err: dbgRedact(lastErr, 160) });
  return {
    id: npc.id, name: npc.name, thought: '（模型未能给出有效反应）',
    speech: '', action: `${npc.name}沉默了一瞬。`, environment: '', moved: false, location: ''
  };
}
function arbitrate(reactions, story) {
  // 规则裁决：同一场景内出现直接争夺/攻击时，按角色能力描述与稳定顺序裁一次（不在比较器里掷骰或读全局）。
  const s = story || null;
  const conflictWords = /抢|夺|扑|刺|斩|抓|撞|推开|按住/;
  const clash = (reactions || []).filter(r => conflictWords.test(r.action || ''));
  if (clash.length < 2) return reactions;
  const orderOf = r => Math.max(0, (reactions || []).indexOf(r));
  const abilityScore = r => {
    const c = s ? characterById(s, r.id) : null;
    return /刀|剑|武|快|力|杀/.test((c && (c.abilities || '')) || '') ? 1 : 0;
  };
  const ordered = reactions.slice().sort((a, b) => {
    const diff = abilityScore(b) - abilityScore(a);
    if (diff) return diff;
    return (orderOf(a) - orderOf(b)) || String(a.id || '').localeCompare(String(b.id || ''));
  });
  ordered.forEach((r, i) => {
    if (i === 0) r.action = (r.action || '') + '（先一步得手）';
    else r.action = (r.action || '').replace(/^(.*?)(扑|抓|夺|抢|刺|斩)/, '$1终究慢了半拍，$2');
  });
  return ordered;
}

/* ---------------- 叙事编织 ---------------- */
async function weaveNarrative(s, actionText, reactions, msg) {
  const last = [...s.messages].reverse().find(m => m.role === 'assistant' && m.text && m.id !== msg.id);
  const messages = [
    { role: 'system', content: weaveSystemPrompt(s, actionText) },
    { role: 'user', content: weaveUserPrompt(s, actionText, reactions, last ? last.text : '') }
  ];
  const res = await llmChat(messages, {
    kind: 'tiandao', story: s, maxTokens: 1500, temperature: 0.9, stream: true,
    onDelta: (piece, full) => updateStreaming(s, msg, full)
  });
  return res.text || msg.text || '';
}
async function soloNarrative(s, actionText, msg) {
  const messages = [
    { role: 'system', content: soloSystemPrompt(s, actionText) },
    { role: 'user', content: soloUserPrompt(s, actionText) }
  ];
  const res = await llmChat(messages, {
    kind: 'tiandao', story: s, maxTokens: 1100, temperature: 0.9, stream: true,
    onDelta: (piece, full) => updateStreaming(s, msg, full)
  });
  return res.text || msg.text || '';
}

/* ---------------- 记忆写入 ---------------- */
function localMemories(s, narrative, actionText, participants, roundId, opt) {
  const o = opt || {};
  const loc = s.player.currentLocation || '';
  const names = participants.map(p => charName(s, p));
  const imp = /死|杀|血|断|毁|真相|秘密|突破|背叛|盟|宣战|陨落|成神|大火|爆炸/.test(narrative + actionText) ? 8
    : (/攻击|逃|救|告白|决裂|受伤|追|藏/.test(narrative + actionText) ? 6 : 4);
  const actionShort = clampText(actionText.replace(/\s+/g, ' '), 48);
  const narrShort = clampText(narrative.replace(/\s+/g, ' '), 70);
  const out = [];
  for (const p of participants) {
    const isPlayer = p === 'player';
    const me = isPlayer ? (s.player.name || '你') : charName(s, p);
    const others = names.filter(n => n !== me).join('、');
    // 兜底按角色视角分别写：玩家记住自己的行动与见闻，NPC 记住自己亲历的片段，避免全场同一句话。
    const event = isPlayer
      ? `你（${me}）：${actionShort}。${narrShort}`
      : `你（${me}）当时在场${others ? '，与' + others + '同处一地' : ''}：${s.player.name}${actionShort}；你亲历的经过：${narrShort}`;
    out.push({
      charId: p, type: 'episodic', time: s.instance.currentTime, location: o.location || loc,
      people: names.filter(n => n !== me), event: event.slice(0, 220),
      importance: imp, roundId, stageId: storyModeOn(s) ? s.story.stageId : ''
    });
  }
  return out;
}
function resolveMemorySubject(s, rawSubject) {
  const subj = String(rawSubject == null ? '' : rawSubject).trim();
  if (!subj) return '';
  if (subj === 'player' || subj === '玩家' || subj === s.player.name) return 'player';
  const npc = s.npcs.find(n => n.id === subj || n.name === subj);
  return npc ? npc.id : '';
}
async function extractMemories(s, narrative, actionText, participants, roundId, token, opt) {
  const o = opt || {};
  const noPlayer = !!o.noPlayer;
  const background = !!o.background;
  const participantsForPrompt = noPlayer ? participants.filter(p => p !== 'player') : participants;
  let mems = [];
  let modelOk = false;
  if (hasOwnLLM('memory', s)) {
    try {
      const p = memoryExtractPrompt(s, narrative, actionText, participantsForPrompt, { noPlayer });
      const res = await withTimeout(llmChat([
        { role: 'system', content: p.system },
        { role: 'user', content: p.user }
      ], { kind: 'memory', story: s, maxTokens: 700, temperature: 0.4, stream: false }), 15000, '记忆提取超时');
      const arr = extractJSON(res.text);
      if (Array.isArray(arr)) {
        modelOk = true;
        mems = arr.map(x => {
          if (!x || !x.event) return null;
          const charId = resolveMemorySubject(s, x.subject);
          if (!charId) return null;
          if (noPlayer && charId === 'player') return null;
          return {
            charId, type: 'episodic', time: x.time || s.instance.currentTime, location: x.location || o.location || (noPlayer ? '' : s.player.currentLocation) || '',
            people: Array.isArray(x.people) ? x.people : [], event: String(x.event).slice(0, 220),
            importance: Math.max(1, Math.min(10, parseInt(x.importance, 10) || 5)), roundId,
            stageId: storyModeOn(s) ? s.story.stageId : ''
          };
        }).filter(Boolean).slice(0, 4);
      }
    } catch (e) { }
  }
  // 后台自主行为没有前台消息可锚定；显式 background 跳过消息存在检查，普通轮次仍防止回滚后误写记忆。
  const alive = () => background || ((!roundId || s.messages.some(m => m.roundId === roundId)) && (!token || s.messages.some(m => m.id === token)));
  if (!alive()) return [];
  if (!modelOk) {
    mems = typeof o.local === 'function'
      ? o.local()
      : localMemories(s, narrative, actionText, participants, roundId);
  }
  if (!alive()) return [];
  mems.forEach(m => addMemory(s, m));
  return mems;
}
async function judgeSignificance(s, narrative, kind, roundId) {
  if (!hasLLM('tiandao', s)) return null;
  try {
    const p = significancePrompt(s, narrative, kind);
    const res = await withTimeout(llmChat([
      { role: 'system', content: p.system },
      { role: 'user', content: p.user }
    ], { kind: 'tiandao', story: s, maxTokens: 220, temperature: 0.2, stream: false }), 20000, '世界事件判定超时');
    const j = extractJSON(res.text);
    if (!j || !j.significant) return null;
    const people = Array.isArray(j.people) && j.people.length
      ? j.people.slice(0, 8)
      : [s.player.name, ...sceneNPCs(s).map(n => n.name)].filter(Boolean).slice(0, 8);
    const ev = addEvent(s, {
      time: s.instance.currentTime, category: ['地理', '文化', '法则', '格局'].includes(j.category) ? j.category : '格局',
      title: clampText(j.title || '世界变动', 24), desc: clampText(j.desc || narrative, 160),
      importance: Math.max(1, Math.min(10, parseInt(j.importance, 10) || 7)),
      location: normalizeLocation(j.location) || s.player.currentLocation || '',
      people, state: clampText(j.state || '', 90), roundId
    });
    return ev;
  } catch (e) { return null; }
}
async function maybeEvolve(s, participants, roundId) {
  for (const id of participants) {
    const c = characterById(s, id);
    if (!c) continue;
    const high = memoriesOf(s, id).filter(m => m.importance >= 7);
    if (high.length < 5) continue;
    if (!hasLLM('character', s)) continue;
    // 只有自上次评估后出现了新的高重要性记忆才再次评估，避免同一批记忆反复触发。
    const latestTs = high.reduce((mx, m) => Math.max(mx, Number(m.ts) || 0), 0);
    if (c.lastEvalMemoryTs != null && latestTs <= c.lastEvalMemoryTs) continue;
    if (c.lastEvalAt && nowTs() - c.lastEvalAt < 10 * 60 * 1000) continue;
    c.lastEvalAt = nowTs();
    c.lastEvalMemoryTs = latestTs;
    try {
      const p = evolutionPrompt(s, c, id);
      const res = await llmChat([
        { role: 'system', content: p.system },
        { role: 'user', content: p.user }
      ], { kind: 'character', story: s, maxTokens: 420, temperature: 0.4, stream: false });
      const j = extractJSON(res.text);
      if (!j || !j.should_evolve) continue;
      const before = { personality: c.personality, currentGoal: c.currentGoal, emotion: c.emotion, beliefs: c.beliefs, abilities: c.abilities, relationships: c.relationships };
      if (j.personality_change) c.personality = j.personality_change;
      if (j.goal_change) c.currentGoal = j.goal_change;
      if (j.emotion) c.emotion = j.emotion;
      if (j.belief_change) c.beliefs = j.belief_change;
      if (j.abilities_change) c.abilities = j.abilities_change;
      if (j.relationships_change) c.relationships = j.relationships_change;
      const traitIds = [];
      if (j.appearance_change) {
        const tid = addCharacterTrait(s, c, 'appearance', j.appearance_change, roundId);
        if (tid) traitIds.push(tid);
      }
      if (j.habit_change) {
        const lastMins = c.lastHabitAt ? worldMinutesBetween(c.lastHabitAt, s.instance.currentTime) : Infinity;
        if (lastMins >= 43200) {
          const hid = addCharacterTrait(s, c, 'habit', j.habit_change, roundId);
          if (hid) { traitIds.push(hid); c.lastHabitAt = s.instance.currentTime; }
        }
      }
      c.evolutionVersion = (c.evolutionVersion || 1) + 1;
      c.lastEvolutionAt = new Date().toISOString();
      s.evolutions.unshift({
        id: uid('evo'), npcId: id, name: c.name, time: s.instance.currentTime,
        changeType: j.change_type || 'personality', description: clampText(j.description || '', 160),
        trigger: clampText(j.trigger_reason || '', 120), traitId: traitIds[0] || '', traitIds,
        before, after: { personality: c.personality, currentGoal: c.currentGoal, emotion: c.emotion, beliefs: c.beliefs, abilities: c.abilities, relationships: c.relationships }, ts: nowTs()
      });
      if (s.evolutions.length > 80) s.evolutions = s.evolutions.slice(0, 60);
      if (dbgEnabled()) dbgLog({ type: 'evolve', storyId: s.id, roundId, name: c.name, changeType: j.change_type || 'personality', desc: dbgRedact(j.description || '', 160) });
      toast(`${c.name} 发生了转变：${clampText(j.description || j.change_type, 18)}`);
    } catch (e) { }
  }
}

/* ---------------- 主流程 ---------------- */
async function sendAction(text) {
  const s = activeStory();
  if (!s) return;
  if (!canInteract(s)) return;
  if (generating) return;
  if (!hasAnyLLM(s)) { toast('请先在右侧「模型」配置 API Key', false); return; }
  const roundId = uid('r');
  const userMsg = {
    id: uid('m'), role: 'user', text: String(text).trim(), ts: nowTs(),
    time: s.instance.currentTime, kind: 'action', roundId, prevLocation: s.player.currentLocation
  };
  s.messages.push(userMsg);
  s.instance.lastActiveTime = s.instance.currentTime;
  s.updatedAt = nowTs();
  saveDB(); renderMessages(); renderQuick();
  await runRound(s, { actionText: userMsg.text, roundId, userMsg });
}

async function runRound(s, { actionText, roundId, userMsg, refresh }) {
  setGenerating(true);
  currentAbort = new AbortController();
  const reply = {
    id: uid('m'), role: 'assistant', text: '', ts: nowTs(), pending: true,
    time: s.instance.currentTime, kind: 'narrative', roundId, speaker: '天道'
  };
  if (!refresh) s.messages.push(reply);
  else s.messages.push(reply);
  saveDB(); renderMessages();
  const roundStartLoc = s.player.currentLocation;
  const l1CountBefore = (s.working && Array.isArray(s.working.l1)) ? s.working.l1.length : 0;
  let committed = false;
  try {
    // 先解析移动意图：目的地确定后，同场景角色才是目的地的那些人
    const startLoc = s.player.currentLocation;
    if (!isLocationClaim(s, actionText) && looksLikeMove(actionText) && hasPlaceHint(actionText)) {
      const dest = await inferMove(s, '', actionText);
      if (dest) {
        s.player.currentLocation = dest;
        addL1(s, roundId, 'player', `你从${startLoc || '未知'}来到${dest}。`);
      }
    }
    const npcs = sceneNPCs(s).slice(0, MAX_SCENE_REACTIONS);
    // 同场 NPC 依次推演，并把已推演角色的言行传给后面的 NPC，形成相互感知。
    const reactions = [];
    for (const n of npcs) {
      const r = await inferNPC(s, n, actionText, reactions.slice());
      if (r) reactions.push(r);
    }
    const ordered = reactions.length > 1 ? arbitrate(reactions, s) : reactions;
    let raw = '';
    if (ordered.length) raw = await weaveNarrative(s, actionText, ordered, reply);
    else raw = await soloNarrative(s, actionText, reply);

    if (!raw || !raw.trim()) throw new Error('模型没有返回内容');
    const parsed = parseLocationBlock(raw);
    let narrative = parsed.text || raw;
    narrative = governNarrative(s, narrative);
    const locConflicts = locationClaimConflicts(s, actionText);
    if (locConflicts.length) narrative = await guardLocationClaims(s, narrative, actionText, locConflicts);
    if (storyModeOn(s)) {
      const reasons = stageDeviationSignals(s, narrative + '\n' + actionText);
      if (reasons.length) markPlanStale(s, reasons);
      const guard = await runSpoilerGuard(s, narrative);
      if (guard.action !== 'none') narrative = guard.text;
    }
    const safeAction = actionText;
    if (dbgEnabled()) {
      dbgLog({
        type: 'round', storyId: s.id, roundId, action: dbgRedact(actionText, 200),
        scene: npcs.map(n => n.name),
        reactions: ordered.map(r => ({
          id: r.id, name: r.name, moved: r.moved, location: r.location || '',
          thought: dbgRedact(r.thought, 120), speech: dbgRedact(r.speech, 160),
          action: dbgRedact(r.action, 160), environment: dbgRedact(r.environment, 120)
        })),
        locationMoved: parsed.moved, location: parsed.location || '',
        narrativeLen: narrative.length,
        narrative: dbgRedact(narrative, 6000)
      });
    }

    // 位置更新：玩家与 NPC（含首次定位、完整性校验与补全）
    const prevLoc = s.player.currentLocation;
    if (!isLocationClaim(s, actionText) && parsed.moved && parsed.location) {
      const loc = await resolveLocation(s, parsed.location, actionText + '\n' + narrative, true, s.player.currentLocation);
      if (loc && loc !== prevLoc) {
        s.player.currentLocation = loc;
        addL1(s, roundId, 'player', `你从${prevLoc || '未知'}来到${loc}。`);
      }
    } else if (!isLocationClaim(s, actionText) && (!parsed.found || !parsed.location) && looksLikeMove(actionText)) {
      // 位置块没写或写歪时的兜底：从叙事里再判断一次，避免位置滞后几轮
      const dest = await inferMove(s, narrative, actionText);
      if (dest && dest !== prevLoc) {
        s.player.currentLocation = dest;
        addL1(s, roundId, 'player', `你从${prevLoc || '未知'}来到${dest}。`);
      }
    }
    for (const r of ordered) {
      const npc = characterById(s, r.id);
      if (!npc) continue;
      // NPC 的位置只能由他自己的动作改变；玩家说错的去向不能把 NPC 带走。
      sanitizeReactionLocation(s, npc, r, actionText);
      if (!r.location) continue;
      const wasPlaceholder = isPlaceholderLocation(s, npc.currentLocation);
      if (!r.moved && !wasPlaceholder) continue;
      const loc = await resolveLocation(s, r.location, actionText + '\n' + narrative, !!r.moved, npc.currentLocation);
      if (loc) npc.currentLocation = loc;
    }

    finishMessage(s, reply, narrative);
    committed = true;
    if (s.id === DB.activeId) { renderLeft(); renderHeader(); }

    // L1 工作记忆
    const reactionsText = ordered.map(r => `${r.name}${r.speech ? `说「${clampText(r.speech, 40)}」` : ''}${r.action ? `，${clampText(r.action, 40)}` : ''}`).join('；');
    addL1(s, roundId, 'player', `你${clampText(safeAction, 60)}${reactionsText ? '；' + reactionsText : ''}`);
    for (const r of ordered) addL1(s, roundId, r.id, `${s.player.name}${clampText(actionText, 50)}；你${clampText(r.action || r.speech || '保持沉默', 50)}`);

    const participants = ['player', ...ordered.map(r => r.id)];
    reply.time = s.instance.currentTime;
    s.instance.lastActiveTime = s.instance.currentTime;
    s.updatedAt = nowTs();
    saveDB(); renderMessages();

    // 记忆 / 事件 / 演化（异步，不阻塞输入）
    extractMemories(s, narrative, safeAction, participants, roundId, reply.id).then(() => {
      if (!s.messages.some(m => m.roundId === roundId) || !s.messages.some(m => m.id === reply.id)) return;
      saveDB(); if (s.id === DB.activeId) { renderRight(); renderLeft(); }
      maybeEvolve(s, participants, roundId).catch(() => { });
    }).catch(() => { });
    extractDisclosures(s, narrative, safeAction, participants, roundId, reply.id).then(() => {
      if (s.id === DB.activeId) { renderRight(); renderLeft(); }
    }).catch(() => { });
    judgeSignificance(s, narrative, '玩家互动', roundId).then(ev => {
      if (!ev) return;
      if (!s.messages.some(m => m.roundId === roundId)) { s.events = s.events.filter(e => e.roundId !== roundId); return; }
      if (storyModeOn(s)) syncStageReveals(s);
      saveDB(); if (s.id === DB.activeId) renderRight();
      toast('世界事件簿新增：' + ev.title);
    }).catch(() => { });

    // 时间随互动轻微推进
    const addMin = 2 + Math.min(8, actionText.length / 12);
    bumpInstanceTime(s, addMin);
    syncCharacterAges(s);
    if (storyModeOn(s)) {
      syncStageReveals(s);
      const offered = await maybeAdvanceStage(s);
      if (!offered) offerReplan(s);
      if (s.id === DB.activeId) renderLeft();
    }
    saveDB();
    renderHeader();
  } catch (e) {
    // 本轮没有成功落定：回滚预移动与预写入的 L1，避免失败请求改动世界状态。
    if (!committed) {
      s.player.currentLocation = roundStartLoc;
      if (s.working && Array.isArray(s.working.l1)) s.working.l1 = s.working.l1.slice(0, l1CountBefore);
    }
    const isStop = /aborted|abort/i.test(e && e.message);
    if (isStop) {
      if (reply.text && reply.text.trim()) finishMessage(s, reply, maskStream(reply.text));
      else s.messages = s.messages.filter(m => m.id !== reply.id);
      toast('已停止生成');
    } else {
      s.messages = s.messages.filter(m => m.id !== reply.id);
      s.messages.push({
        id: uid('m'), role: 'system', kind: 'note', text: `模型连接失败：${e.message}。可在右侧「模型」检查配置。`,
        ts: nowTs(), time: s.instance.currentTime, roundId
      });
      toast('生成失败：' + e.message, false);
    }
  } finally {
    currentAbort = null;
    trimMessages(s);
    setGenerating(false);
    s.updatedAt = nowTs();
    saveDB(); renderAll();
  }
}

async function maybeNaturalEvent(s) {
  if (!s || !hasLLM('tiandao', s)) return;
  const mins = s.instance._eventClock || 0;
  if (mins < 360) return;
  s.instance._eventClock = 0;
  const recent = (Array.isArray(s.autoLog) ? s.autoLog : []).slice(-5)
    .map(m => `${m.speaker || 'NPC'}：${String(m.text || '').replace(/\s+/g, ' ').slice(0, 80)}`).join('\n');
  const text = recent || '世界在这段时间里平静地运转，没有玩家行动。';
  const ev = await judgeSignificance(s, text, '自然时间', '');
  if (ev) {
    saveDB();
    if (s.id === DB.activeId) renderRight();
    toast('世界事件簿新增：' + ev.title);
  }
}

function addCharacterTrait(s, c, type, text, roundId) {
  if (!c || !text) return;
  const key = type === 'appearance' ? 'appearanceTraits' : 'habitTraits';
  c[key] = c[key] || [];
  const t = clampText(String(text), 90);
  if (!t || c[key].some(x => x.text === t)) return;
  const id = uid('tr');
  c[key].unshift({ id, text: t, time: s.instance.currentTime, roundId: roundId || '', source: 'evolution' });
  if (c[key].length > 12) c[key].length = 12;
  return id;
}

// 回退一条演化：恢复该条记录发生前的字段，并删除该角色更新的演化记录
function revertEvolution(s, evoId) {
  if (!s) return false;
  const idx = s.evolutions.findIndex(e => e.id === evoId);
  if (idx < 0) return false;
  const evo = s.evolutions[idx];
  const c = evo.npcId === 'player' ? s.player : (s.npcs || []).find(n => n.id === evo.npcId);
  if (!c) return false;
  const b = evo.before || {};
  for (const k of ['personality', 'currentGoal', 'emotion', 'beliefs', 'abilities', 'relationships']) {
    if (b[k] !== undefined) c[k] = b[k];
  }
  if (b.age !== undefined && b.age !== '') {
    c.age = b.age;
    resetAgeAnchor(s, c);
  }
  const traitIds = Array.from(new Set(
    [].concat(evo.traitIds || [], evo.traitId ? [evo.traitId] : []).filter(Boolean)
  ));
  if (traitIds.length) {
    const drop = t => !traitIds.includes(t.id);
    if (Array.isArray(c.appearanceTraits)) c.appearanceTraits = c.appearanceTraits.filter(drop);
    if (Array.isArray(c.habitTraits)) c.habitTraits = c.habitTraits.filter(drop);
  }
  let removed = 0;
  s.evolutions = s.evolutions.filter((e, i) => {
    if (e.npcId !== evo.npcId || i > idx) return true;
    removed++; return false;
  });
  c.evolutionVersion = Math.max(1, (c.evolutionVersion || 1) - Math.max(1, removed));
  c.lastEvolutionAt = '';
  return true;
}

function purgeRoundData(s, roundIds) {
  if (!s || !roundIds || !roundIds.size) return;
  const has = id => !!id && roundIds.has(id);
  s.memories = s.memories.filter(m => !has(m.roundId));
  s.working.l1 = s.working.l1.filter(e => !has(e.roundId));
  s.events = s.events.filter(e => !has(e.roundId));
  s.bookmarks = s.bookmarks.filter(b => !has(b.roundId));
  for (const c of [s.player, ...(s.npcs || [])]) {
    if (!c) continue;
    if (Array.isArray(c.appearanceTraits)) c.appearanceTraits = c.appearanceTraits.filter(t => !has(t.roundId));
    if (Array.isArray(c.habitTraits)) c.habitTraits = c.habitTraits.filter(t => !has(t.roundId));
  }
}

async function refreshLast() {
  const s = activeStory(); if (!s) return;
  if (!canInteract(s)) return;
  if (generating) return;
  if (!hasAnyLLM(s)) { toast('请先配置模型', false); return; }
  const idx = [...s.messages].map(m => m).findLastIndex(m => m.role === 'assistant');
  if (idx < 0) { toast('还没有可刷新的叙事', false); return; }
  const reply = s.messages[idx];
  let userIdx = -1;
  for (let i = idx - 1; i >= 0; i--) if (s.messages[i].role === 'user') { userIdx = i; break; }
  if (userIdx < 0) {
    // 开场没有对应的玩家行动：把它当作「重写开场」，而不是报错。
    const before = s.messages.slice(0, idx);
    const onlyOpening = before.every(m => m.role === 'system');
    if (!onlyOpening) { toast('这条叙事没有对应的玩家行动，暂时无法重写', false); return; }
    const removed = s.messages.slice(idx);
    const rounds = new Set(removed.map(m => m.roundId).filter(Boolean));
    purgeRoundData(s, rounds);
    s.messages = [];
    saveDB(); renderMessages();
    toast('正在重写开场…');
    await generateOpening(s);
    return;
  }
  const userMsg = s.messages[userIdx];
  const roundId = userMsg.roundId || reply.roundId || uid('r');
  // 清掉本轮及其后所有消息的派生物（含 NPC 自主、跳转、空洞记忆）
  const removed = s.messages.slice(idx);
  const rounds = new Set(removed.map(m => m.roundId).filter(Boolean));
  rounds.add(roundId);
  purgeRoundData(s, rounds);
  s.messages = s.messages.slice(0, idx);
  s.player.currentLocation = userMsg.prevLocation || s.player.currentLocation;
  saveDB(); renderMessages();
  toast('正在重写这一段…');
  await runRound(s, { actionText: userMsg.text, roundId, userMsg, refresh: true });
}

function undoLast() {
  const s = activeStory(); if (!s) return;
  if (generating) { toast('正在生成，稍后再试', false); return; }
  const idx = [...s.messages].map(m => m).findLastIndex(m => m.role === 'user');
  if (idx < 0) { toast('还没有可撤回的行动', false); return; }
  openDialog({
    title: '撤回最后一次行动？<br><span style="font-size:12px;color:#bdbdbd">该轮叙事、记忆与事件将一并移除；只影响本机存档。</span>',
    ok: '撤回', okClass: 'danger', onOk: () => {
      const removed = s.messages.slice(idx);
      const roundIds = new Set(removed.map(m => m.roundId).filter(Boolean));
      const first = s.messages[idx];
      purgeRoundData(s, roundIds);
      s.messages = s.messages.slice(0, idx);
      if (first && first.prevLocation) s.player.currentLocation = first.prevLocation;
      s.updatedAt = nowTs();
      saveDB(); renderAll(); toast('已撤回');
    }
  });
}

async function continueStory() {
  const s = activeStory(); if (!s) return;
  if (!canInteract(s)) return;
  if (generating) return;
  if (!hasAnyLLM(s)) { toast('请先配置模型', false); return; }
  if (!s.messages.some(m => m.role === 'assistant' || m.role === 'npc')) { toast('暂无可继续的剧情，请先进行互动', false); return; }
  const roundId = uid('r');
  const reply = { id: uid('m'), role: 'assistant', text: '', ts: nowTs(), pending: true, time: s.instance.currentTime, kind: 'narrative', roundId, speaker: '天道' };
  s.messages.push(reply);
  setGenerating(true);
  saveDB(); renderMessages();
  try {
    const actionText = '你沉默着，没有立刻行动，任由这一刻继续。';
    const raw = await soloNarrative(s, actionText, reply);
    const parsed = parseLocationBlock(raw);
    let narrative = parsed.text || raw;
    narrative = governNarrative(s, narrative);
    if (parsed.moved && parsed.location) {
      const loc = await resolveLocation(s, parsed.location, narrative, true, s.player.currentLocation);
      if (loc) s.player.currentLocation = loc;
    }
    finishMessage(s, reply, narrative);
    addL1(s, roundId, 'player', `你静观其变；${clampText(narrative, 80)}`);
    extractMemories(s, narrative, actionText, ['player', ...sceneNPCs(s).map(n => n.id)], roundId, reply.id).catch(() => { });
    bumpInstanceTime(s, 20 + Math.round(Math.random() * 40));
    syncCharacterAges(s);
    s.instance.lastActiveTime = s.instance.currentTime;
    s.updatedAt = nowTs();
    saveDB();
  } catch (e) {
    s.messages = s.messages.filter(m => m.id !== reply.id);
    toast('继续失败：' + e.message, false);
  } finally {
    trimMessages(s);
    setGenerating(false); saveDB(); renderAll();
  }
}

/* ---------------- 开场 / 起始位置 ---------------- */
async function ensureStartLocation(s) {
  if (s.player.currentLocation && !isPlaceholderLocation(s, s.player.currentLocation)) return s.player.currentLocation;
  const preset = PRESETS.find(p => p.id === s.world.presetId);
  if (preset && preset.startLocation) {
    s.player.currentLocation = normalizeLocation(preset.startLocation) || preset.startLocation;
    return s.player.currentLocation;
  }
  if (hasLLM('tiandao', s)) {
    try {
      const p = startLocationPrompt(s);
      const res = await llmChat([{ role: 'system', content: p.system }, { role: 'user', content: p.user }],
        { kind: 'tiandao', story: s, maxTokens: 260, temperature: 0.6, stream: false });
      const j = extractJSON(res.text);
      const loc = normalizeLocation(j && j.location);
      if (loc && !locationIncomplete(s, loc)) { s.player.currentLocation = loc; return loc; }
    } catch (e) { }
  }
  s.player.currentLocation = '起点';
  return s.player.currentLocation;
}

async function generateOpening(s) {
  if (generating) return;
  if (s.messages.length) return;
  if (s.instance.timeStatus !== 'running') {
    s.instance.timeStatus = 'running';
    s.instance.lastTick = nowTs();
    saveDB();
  }
  setGenerating(true);
  toast('天道正在编织开场…');
  try {
    await ensureStartLocation(s);
    // 剧情模式：开场前按当前阶段初始化 NPC 位置，确保开场叙事受当前阶段约束。
    if (storyModeOn(s)) {
      const st = currentStage(s);
      if (st) await ensureStageNpcLocations(s, st, { apply: true, updateSeed: s.messages.length === 0 });
    }
    // 自定义世界的 NPC 若没有位置，让其中 1-2 个出现在玩家附近
    const preset = PRESETS.find(p => p.id === s.world.presetId);
    if (!preset) {
      const noLoc = s.npcs.filter(n => !n.currentLocation);
      noLoc.slice(0, 2).forEach(n => { n.currentLocation = s.player.currentLocation; });
    }
    const reply = { id: uid('m'), role: 'assistant', text: '', ts: nowTs(), pending: true, time: s.instance.currentTime, kind: 'narrative', roundId: uid('r'), speaker: '天道' };
    s.messages.push(reply);
    saveDB(); renderMessages();
    const p = welcomePrompt(s);
    const res = await llmChat([{ role: 'system', content: p.system }, { role: 'user', content: p.user }], {
      kind: 'tiandao', story: s, maxTokens: 1600, temperature: 0.92, stream: true,
      onDelta: (piece, full) => updateStreaming(s, reply, full)
    });
    const parsed = parseLocationBlock(res.text || reply.text || '');
    let narrative = parsed.text || '故事从这里开始。';
    narrative = governNarrative(s, narrative);
    if (storyModeOn(s)) {
      const reasons = stageDeviationSignals(s, narrative);
      if (reasons.length) markPlanStale(s, reasons);
      const guard = await runSpoilerGuard(s, narrative);
      if (guard.action !== 'none') narrative = guard.text;
    }
    if (parsed.moved && parsed.location) {
      const loc = await resolveLocation(s, parsed.location, narrative, true, s.player.currentLocation);
      if (loc) s.player.currentLocation = loc;
    }
    finishMessage(s, reply, narrative);
    addL1(s, reply.roundId, 'player', `你来到了${s.player.currentLocation}。`);
    s.instance.lastActiveTime = s.instance.currentTime;
    s.updatedAt = nowTs();
    saveDB(); renderAll();
    setTimeout(() => scrollToMessageTop(reply.id), 60);
  } catch (e) {
    if (typeof dbgEnabled === 'function' && dbgEnabled()) {
      dbgLog({ type: 'opening_error', storyId: s.id, err: String((e && e.message) || e) });
    }
    const fallback = s.world.opening || `${s.world.name}的故事从这里开始。`;
    const pending = s.messages.find(m => m.pending && (m.role === 'assistant' || m.role === 'npc'));
    if (pending) finishMessage(s, pending, fallback);
    else s.messages.push({
      id: uid('m'), role: 'assistant', kind: 'narrative', speaker: '天道', text: fallback,
      ts: nowTs(), time: s.instance.currentTime, roundId: uid('r')
    });
    toast('开场生成失败：' + e.message, false);
    saveDB(); renderAll();
  } finally {
    trimMessages(s);
    setGenerating(false); saveDB(); renderAll();
  }
}

/* ---------------- 时间跳转 ---------------- */
async function jumpTime(targetRaw) {
  const s = activeStory(); if (!s) return;
  if (!canInteract(s)) return;
  const target = guessDateTime(targetRaw, s.instance.currentTime);
  if (!target) { toast('无法识别该时间，请写成「贞观三年三月初五」或「2026-11-20 08:00」', false); return; }
  const cur = parseWorldTime(s.instance.currentTime), tgt = parseWorldTime(target);
  if (!cur || !tgt || timeToMinutes(tgt) <= timeToMinutes(cur)) { toast('时间跳转只能前往未来', false); return; }
  const from = s.instance.currentTime;
  openDialog({
    title: `跳转到「${esc(target)}」？<br><span style="font-size:12px;color:#bdbdbd">跳转期间的时间空白会由天道与角色 Agent 填补为记忆。</span>`,
    ok: '跳转', onOk: async () => {
      const jumpRound = uid('r');
      s.instance.currentTime = target;
      s.instance._timeCarry = 0;
      s.instance.lastActiveTime = target;
      syncCharacterAges(s);
      s.messages.push({
        id: uid('m'), role: 'system', kind: 'jump', text: `时间跳转：${from} → ${target}`,
        ts: nowTs(), time: target, roundId: jumpRound
      });
      addEvent(s, { time: target, category: '格局', title: '时间线跳转', desc: `世界时间由 ${from} 跳转至 ${target}。`, importance: 6, roundId: jumpRound });
      saveDB(); renderAll();
      toast('正在填补时间空白…');
      await fillGap(s, from, target, jumpRound);
      if (storyModeOn(s)) { syncStageReveals(s); const offered = await maybeAdvanceStage(s); if (!offered) offerReplan(s); }
      saveDB(); renderAll();
    }
  });
}
async function fillGap(s, from, to, roundId) {
  const subjects = ['player', ...s.npcs.slice(0, 4).map(n => n.id)];
  const range = { start: from, end: to };
  for (const id of subjects) {
    let mem = null;
    const kindName = id === 'player' ? 'tiandao' : 'character';
    if (hasLLM(kindName, s)) {
      try {
        const p = gapPrompt(s, from, to, s.player.currentGoal || '', id);
        const res = await llmChat([{ role: 'system', content: p.system }, { role: 'user', content: p.user }],
          { kind: kindName, story: s, maxTokens: 520, temperature: 0.7, stream: false });
        const j = extractJSON(res.text);
        if (j && j.event) {
          mem = {
            charId: id, type: 'episodic', time: to, timeRange: range,
            location: (j.location ? normalizeLocation(j.location) : '') || (id === 'player' ? s.player.currentLocation : (characterById(s, id) || {}).currentLocation) || '',
            people: Array.isArray(j.people) ? j.people : [], event: String(j.event).slice(0, 240),
            importance: Math.max(1, Math.min(10, parseInt(j.importance, 10) || 5))
          };
          const jloc = normalizeLocation(j.location);
          if (jloc && !locationIncomplete(s, jloc)) {
            if (id === 'player') s.player.currentLocation = jloc;
            else { const c = characterById(s, id); if (c) c.currentLocation = jloc; }
          }
        }
      } catch (e) { }
    }
    if (!mem) {
      const name = charName(s, id);
      mem = {
        charId: id, type: 'episodic', time: to, timeRange: range,
        location: id === 'player' ? (s.player.currentLocation || '') : ((characterById(s, id) || {}).currentLocation || ''),
        people: [], event: `${from} 至 ${to}，${name}在自己的生活里度过了一段平静而模糊的日子。`,
        importance: 3
      };
    }
    mem.roundId = roundId || '';
    mem.stageId = storyModeOn(s) ? s.story.stageId : '';
    addMemory(s, mem);
    addL1(s, roundId || '', id, `[${from} → ${to}] ${clampText(mem.event, 90)}`);
  }
  s.messages.push({
    id: uid('m'), role: 'system', kind: 'note',
    text: `时间空白已填补：${from} → ${to}。相关记忆可在右侧「记忆」查看。`,
    ts: nowTs(), time: to
  });
  trimMessages(s);
  toast('时间空白已填补');
}

async function judgeGapEvent(s, from, to) {
  if (!hasLLM('tiandao', s)) return;
  const mems = s.memories.filter(m => m.timeRange && m.timeRange.start === from && m.timeRange.end === to).slice(0, 6);
  if (!mems.length) return;
  const text = mems.map(m => `${charName(s, m.charId)}：${m.event}`).join('\n');
  const ev = await judgeSignificance(s, text, '离线/时间跨越', '');
  if (ev) {
    ev.time = to;
    ev.location = s.player.currentLocation || '';
    ev.people = [...new Set(mems.flatMap(m => m.people || []))].slice(0, 8);
    ev.state = '世界在空白期内继续运转。';
    saveDB();
  }
}

/* ---------------- NPC 自主行为 / 离线记忆 ---------------- */
function npsGroups(s) {
  const groups = {};
  for (const n of s.npcs) {
    if (!n.currentLocation) continue;
    (groups[n.currentLocation] = groups[n.currentLocation] || []).push(n);
  }
  return groups;
}
function autonomyCandidates(s) {
  const playerLoc = s.player.currentLocation || '';
  return (s.npcs || []).filter(n => {
    if (!n || !n.name || n.auto) return false;
    if (!n.currentLocation || isPlaceholderLocation(s, n.currentLocation)) return false;
    // 玩家不在场（不与该 NPC 同处一地）时才允许后台自主行动。
    return !sameLocation(n.currentLocation, playerLoc);
  });
}
async function autonomousTick(s, opt) {
  const o = opt || {};
  if (document.hidden) return;
  if (generating) return;
  if (!hasLLM('character', s) && !hasLLM('tiandao', s)) return;
  if (s.instance.timeStatus !== 'running') return;
  const now = nowTs();
  const nextAt = Number(s.instance._autoNextAt) || 0;
  // tick 调度按现实 1 分钟节拍（scheduled）；直接调用保留旧 _pendingAuto 兼容，供测试与旧存档使用。
  if (o.scheduled) {
    if (now < nextAt) return;
  } else if ((s.instance._pendingAuto || 0) < AUTONOMY_MIN) {
    return;
  }
  if (s._autoBusy) return;
  s._autoBusy = true;
  try {
    const candidates = autonomyCandidates(s);
    if (!candidates.length) {
      // 没有「玩家不在场」的 NPC：本轮不行动，但仍消耗这个现实分钟节拍。
      s.instance._autoNextAt = now + AUTONOMY_REAL_MS;
      s.instance._pendingAuto = 0;
      saveDB();
      return;
    }
    // 记录下一次节拍并清掉旧世界分钟计数，保证现实 1 分钟一次。
    s.instance._autoNextAt = now + AUTONOMY_REAL_MS;
    s.instance._pendingAuto = Math.max(0, (s.instance._pendingAuto || 0) - AUTONOMY_MIN);
    const cursor = Math.max(0, Number(s.instance._autoCursor) || 0);
    const npc = candidates[cursor % candidates.length];
    s.instance._autoCursor = (cursor + 1) % Math.max(1, candidates.length);
    const loc = npc.currentLocation;
    const sceneNPCsList = s.npcs.filter(n => n && n.id !== npc.id && n.currentLocation && sameLocation(n.currentLocation, loc));
    try {
      const p = autonomousSystemPrompt(s, npc, sceneNPCsList);
      const res = await llmChat([{ role: 'system', content: p.system }, { role: 'user', content: p.user }],
        { kind: 'character', story: s, maxTokens: 700, temperature: 0.85, stream: false });
      const parsed = parseLocationBlock(res.text || '');
      let text = sanitizeAutonomousText(parsed.text || '');
      if (!text) return;
      text = governNarrative(s, text);
      text = sanitizeAutonomousText(text);
      if (!text) return;
      const wasPlaceholder = isPlaceholderLocation(s, npc.currentLocation);
      if (parsed.location && (parsed.moved || wasPlaceholder)) {
        const newLoc = await resolveLocation(s, parsed.location, text, !!parsed.moved, npc.currentLocation);
        if (newLoc) npc.currentLocation = newLoc;
      }
      const roundId = uid('r');
      if (dbgEnabled()) dbgLog({ type: 'auto', storyId: s.id, roundId, npc: npc.name, location: npc.currentLocation || loc, len: text.length, head: dbgRedact(text, 200) });
      const entry = {
        id: uid('auto'), npcId: npc.id, speaker: npc.name, text,
        location: npc.currentLocation || loc, time: s.instance.currentTime, ts: nowTs(), roundId
      };
      if (!Array.isArray(s.autoLog)) s.autoLog = [];
      s.autoLog.push(entry);
      if (s.autoLog.length > 20) s.autoLog = s.autoLog.slice(-20);
      addL1(s, roundId, npc.id, `你${clampText(text, 100)}`);
      // 后台自主行为不写入玩家 L1 / 前台 messages，也不触发对话界面渲染；
      // 若判定为世界级事件，judgeSignificance 会写入事件簿，由玩家在世界事件簿查看。
      extractMemories(s, text, `${npc.name}在无人推动时自行行动。`, [npc.id], roundId, entry.id, {
        noPlayer: true,
        background: true,
        location: npc.currentLocation || loc,
        local: () => [{
          charId: npc.id, type: 'episodic', time: s.instance.currentTime, location: npc.currentLocation || loc,
          people: sceneNPCsList.map(n => n.name), event: clampText(text.replace(/\s+/g, ' '), 200),
          importance: /死|杀|血|断|毁|真相|秘密|突破|背叛|盟|宣战|陨落/.test(text) ? 8 : 3,
          roundId, stageId: storyModeOn(s) ? s.story.stageId : ''
        }]
      }).then(() => {
        saveDB();
        if (s.id === DB.activeId) renderRight();
      }).catch(() => { });
      judgeSignificance(s, text, 'NPC 自主行为', roundId).then(ev => {
        if (ev) { saveDB(); if (s.id === DB.activeId) renderRight(); }
      }).catch(() => { });
      s.updatedAt = nowTs();
      saveDB();
    } catch (e) { }
  } finally {
    s._autoBusy = false;
  }
}
async function offlineFill(s) {
  if (s.instance.timeStatus !== 'running') return;
  if (s.instance._filling) return;
  const gap = worldMinutesBetween(s.instance.lastActiveTime, s.instance.currentTime);
  if (gap < OFFLINE_DAY_MIN) return;
  s.instance._filling = true;
  const from = s.instance.lastActiveTime, to = s.instance.currentTime;
  try {
    await fillGap(s, from, to);
    await judgeGapEvent(s, from, to);
    s.instance.lastActiveTime = to;
  } finally {
    s.instance._filling = false;
    saveDB();
  }
}

/* ---------------- 时间线 tick ---------------- */
function tick() {
  const now = nowTs();
  let changed = false;
  for (const s of DB.stories) {
    if (s.instance.timeStatus !== 'running') { s.instance.lastTick = now; continue; }
    const realMin = Math.max(0, (now - (s.instance.lastTick || now)) / 60000);
    s.instance.lastTick = now;
    if (realMin < 0.08) continue;
    const add = realMin * (s.instance.timeSpeed || 1);
    const before = s.instance.currentTime;
    // 中文历法的显示粒度可能是“时辰”（120 分钟），不足一格的推进由 _timeCarry 累积。
    bumpInstanceTime(s, add);
    const next = s.instance.currentTime;
    s.instance._pendingAuto = (s.instance._pendingAuto || 0) + add;
    s.instance._eventClock = (s.instance._eventClock || 0) + add;
    if (next !== before) {
      syncCharacterAges(s);
      changed = true;
    } else if (add >= 1 && !s.instance._timeWarned && !parseWorldTime(before)) {
      // 时间格式无法解析时 advanceWorldTime 会原样返回，时间会永久停在原地。
      s.instance._timeWarned = true;
      if (typeof dbgEnabled === 'function' && dbgEnabled()) {
        dbgLog({ type: 'time_error', storyId: s.id, time: before, msg: '世界时间无法解析，时间不会推进' });
      }
    }
  }
  const s0 = activeStory();
  const running = !!s0 && s0.instance.timeStatus === 'running';
  const autoDue = running && now >= (Number(s0.instance._autoNextAt) || 0);
  const due = running && (autoDue || (s0.instance._eventClock || 0) >= 360);
  if (changed || due) {
    saveDB();
    const s = s0;
    if (s) {
      renderHeader();
      if ($('#drawerLeft') && $('#drawerLeft').classList.contains('show')) refreshLeftTime();
      if (s.instance.timeStatus === 'running') {
        offlineFill(s).catch(() => { });
        if (s.id === DB.activeId && !generating) {
          if (autoDue) autonomousTick(s, { scheduled: true }).catch(() => { });
          maybeNaturalEvent(s).catch(() => { });
          maybeAdvanceStage(s).catch(() => { });
        }
      }
    }
  }
}
let TICK_TIMER = null;
let AUTO_TIMER = null;
/* 自主行动按现实 1 分钟节拍到期，独立于 30 秒一次的世界时间 tick；
   5 秒检查一次只为减少定时误差，不写库、不推进世界时间。 */
function autoTickOnly() {
  const s = activeStory();
  if (!s || s.instance.timeStatus !== 'running' || generating) return;
  if (nowTs() >= (Number(s.instance._autoNextAt) || 0)) autonomousTick(s, { scheduled: true }).catch(() => { });
}
function startTick() {
  if (TICK_TIMER) clearInterval(TICK_TIMER);
  TICK_TIMER = setInterval(tick, TICK_MS);
  if (AUTO_TIMER) clearInterval(AUTO_TIMER);
  AUTO_TIMER = setInterval(autoTickOnly, 5000);
}

/* ---------------- 记忆巩固 ---------------- */
function consolidateLocal(s, silent) {
  // 与全局淘汰共用同一套评分和稳定并列规则。
  pruneMemories(s, true);
  // 本地书签：把最近情景记忆抽象成一条状态书签
  for (const id of ['player', ...s.npcs.map(n => n.id)]) {
    const recent = memoriesOf(s, id).slice(0, 3);
    if (recent.length < 2) continue;
    const q = `${charName(s, id)}最近在做什么？`;
    const answer = recent.map(m => `${m.time}，${clampText(m.event, 60)}`).join('；');
    const exists = s.bookmarks.find(b => b.charId === id && b.question === q);
    if (exists) Object.assign(exists, { answer, time: s.instance.currentTime, ts: nowTs() });
    else addBookmark(s, { charId: id, type: 'state', question: q, answer });
  }
  saveDB();
  if (!silent) toast('记忆已整理');
}
async function refreshBookmarksLLM(s, opts) {
  const silent = !!(opts && opts.silent);
  if (!hasOwnLLM('memory', s)) { consolidateLocal(s, false); return; }
  if (refreshBookmarksLLM._busy) return;
  refreshBookmarksLLM._busy = true;
  let ok = 0;
  try {
  for (const id of ['player', ...sceneNPCs(s).map(n => n.id)]) {
    if (!memoriesOf(s, id).length) continue;
    try {
      const p = bookmarkPrompt(s, id);
      const res = await llmChat([{ role: 'system', content: p.system }, { role: 'user', content: p.user }],
        { kind: 'memory', story: s, maxTokens: 620, temperature: 0.4, stream: false });
      const arr = extractJSON(res.text);
      const items = Array.isArray(arr) ? arr.filter(x => x && x.question).slice(0, 6) : [];
      if (items.length) {
        // 保留手动修正的书签（manual）；模型新条目按问题去重后合并，旧自动书签若未被覆盖也保留。
        const existing = s.bookmarks.filter(b => b.charId === id);
        const manual = existing.filter(b => b.manual);
        const oldAuto = existing.filter(b => !b.manual);
        const next = manual.slice();
        const usedQ = new Set(next.map(b => String(b.question || '').trim()));
        for (const x of items) {
          const q = String(x.question || '').trim().slice(0, 90);
          if (!q || usedQ.has(q)) continue;
          usedQ.add(q);
          next.push({
            id: uid('bm'), charId: id, type: ['concept', 'state', 'behavioral'].includes(x.type) ? x.type : 'concept',
            question: q, answer: String(x.answer || '').slice(0, 260),
            time: s.instance.currentTime, roundId: lastUserRoundId(s), ts: nowTs()
          });
        }
        for (const b of oldAuto) {
          const q = String(b.question || '').trim();
          if (usedQ.has(q)) continue;
          usedQ.add(q);
          next.push(b);
        }
        s.bookmarks = s.bookmarks.filter(b => b.charId !== id).concat(next.slice(0, 60));
        ok++;
      }
    } catch (e) { }
  }
  saveDB();
  if (!silent) toast(ok ? '语义书签已更新' : '还没有可整理的情景记忆', !!ok);
  } finally {
    refreshBookmarksLLM._busy = false;
  }
}
