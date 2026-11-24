/* 推活存錢筒：原創向量插畫（深藍線條＋平塗色塊） */
(function () {
  'use strict';
  const L = '#1B2550', MINT = '#AFE9D2', LEMON = '#FFE45C', CHEEK = '#FFB36B';

  const faces = {
    smile: '<path d="M82 42q4-4 8 0"/><path d="M92 66q4 3 8-1"/>',
    happy: '<path d="M82 44l4-5 4 5"/><path d="M91 63q5 7 10 0z" fill="#fff"/>',
    sigh: '<path d="M82 43h8"/><path d="M93 67h6"/><path d="M115 66c2-4 8-3 8 1c3 0 4 5 0 6h-8c-4 0-4-6 0-7z" fill="#fff" stroke-width="2"/>',
    think: '<path d="M86 41h.1" stroke-width="5"/><path d="M93 67h6"/><path d="M110 6c0-6 10-6 10 0c0 4-5 4-5 9"/><path d="M115 22h.1" stroke-width="3.6"/>',
    content: '<path d="M81 40q4 4 9 0"/><path d="M91 64q5 5 10-1"/>',
    // 有點失落：眼尾下垂、小小的嘴往下彎、一滴眼淚
    sad: '<path d="M81 43.5q4-1 8-4.5"/><path d="M92 69q4-4 8 0"/>' +
      '<path d="M79 46c0 2.5-2 4-2 5.5a2 2 0 0 0 4 0c0-1.5-2-3-2-5.5z" fill="#FFFFFF" stroke-width="1.8"/>'
  };

  // 姿勢：畫在身體前面的東西
  const poses = {
    // 抱著購物袋：袋子在身體前面，一隻小蹄子搭在袋子上
    hug: '<path d="M40 47h32l-2.5 33H42.5z" fill="' + LEMON + '"/>' +
      '<path d="M49 47v-5a7 7 0 0 1 14 0v5"/>' +
      '<path d="M92 73c-6 0-12-2-16-5"/>' +
      '<ellipse cx="72" cy="66" rx="5" ry="4" fill="' + MINT + '"/>',
    // 拍拍肚子：小蹄子放在肚子上，上方有「拍拍」的小線條
    pat: '<path d="M88 74c-7 0-15-2-21-5"/>' +
      '<ellipse cx="63" cy="68" rx="5.5" ry="4.5" fill="' + MINT + '"/>' +
      '<path d="M54 58l-3-4M62 56v-5M70 58l3-4" stroke-width="2.2"/>'
  };

  function pig(o) {
    o = o || {};
    const face = o.face || 'smile', size = o.size || 96, coin = o.coin !== false;
    const h = Math.round(size * 100 / 130);
    return '<svg class="ic" viewBox="0 0 130 100" width="' + size + '" height="' + h + '" aria-hidden="true">' +
      '<g fill="none" stroke="' + L + '" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' +
      (coin ? '<circle cx="62" cy="12" r="8" fill="' + LEMON + '"/><path d="M60 9v6"/>' : '') +
      '<path d="M27 55c-9-1-10-11-3-11c5 0 3 7-3 7"/>' +
      '<path d="M28 52c0-18 16-30 36-30c22 0 40 12 40 30c0 16-16 28-38 28c-22 0-38-11-38-28z" fill="' + MINT + '"/>' +
      '<path d="M73 25l7-12 7 15" fill="' + MINT + '"/>' +
      '<path d="M54 27h14"/>' +
      '<path d="M42 76v11M54 79v9M76 79v9M88 76v11"/>' +
      '<ellipse cx="106" cy="52" rx="7" ry="9" fill="#fff"/><path d="M104 50h.1M108.5 50h.1" stroke-width="3"/>' +
      '<circle cx="84" cy="55" r="4" fill="' + CHEEK + '" stroke="none"/>' +
      (faces[face] || faces.smile) +
      (o.pose ? poses[o.pose] || '' : '') +
      '</g></svg>';
  }

  const IC = {
    hourglass: '<path d="M6 3h12M6 21h12"/><path d="M7.5 3c0 5 4.5 6.5 4.5 9c0 2.5-4.5 4-4.5 9M16.5 3c0 5-4.5 6.5-4.5 9c0 2.5 4.5 4 4.5 9"/><path d="M9.5 19.5l2.5-3 2.5 3z" fill="' + LEMON + '"/>',
    hourglassDone: '<path d="M6 3h12M6 21h12"/><path d="M7.5 3c0 5 4.5 6.5 4.5 9c0 2.5-4.5 4-4.5 9M16.5 3c0 5-4.5 6.5-4.5 9c0 2.5 4.5 4 4.5 9"/><path d="M8.2 20.6c.6-2.6 2-3.8 3.8-4.4c1.8.6 3.2 1.8 3.8 4.4z" fill="' + LEMON + '"/>',
    lock: '<path d="M8 11V8a4 4 0 0 1 8 0v3"/><rect x="5" y="11" width="14" height="10" rx="3" fill="' + MINT + '"/>',
    calendar: '<rect x="4" y="5" width="16" height="15" rx="3" fill="' + MINT + '"/><path d="M8 3v4M16 3v4M4 10h16"/>',
    spark: '<path d="M12 2c1 6 3 8 9 10c-6 2-8 4-9 10c-1-6-3-8-9-10c6-2 8-4 9-10z" fill="' + LEMON + '"/>',
    bag: '<path d="M5 9h14l-1.2 12H6.2z" fill="' + MINT + '"/><path d="M9 9V7a3 3 0 0 1 6 0v2"/>',
    coin: '<circle cx="12" cy="12" r="8" fill="' + LEMON + '"/><path d="M12 8v8"/>',
    heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" fill="' + LEMON + '"/>',
    box: '<path d="M4 8l8-4 8 4v9l-8 4-8-4z" fill="' + MINT + '"/><path d="M4 8l8 4 8-4M12 12v9"/>',
    book: '<path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" fill="' + MINT + '"/><path d="M5 17a3 3 0 0 1 3-3h10"/>',
    gear: '<circle cx="12" cy="12" r="3.2" fill="' + LEMON + '"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
    cloud: '<path d="M7 15a4 4 0 0 1 .6-7.9A5 5 0 0 1 17 8.6 3.3 3.3 0 0 1 16.6 15z" fill="#FFFFFF"/><path d="M9 18l-1 2.5M12.5 18l-1 2.5M16 18l-1 2.5"/>',
    backup:'<rect x="4" y="13" width="16" height="7" rx="2" fill="' + MINT + '"/><path d="M12 3v10M8 9l4 4 4-4"/>',
    flag:'<path d="M6 21V4"/><path d="M6 4h11l-2.5 4L17 12H6z" fill="' + LEMON + '"/>'
  };

  function icon(n, s) {
    s = s || 20;
    return '<svg class="ic" viewBox="0 0 24 24" width="' + s + '" height="' + s + '" aria-hidden="true">' +
      '<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + IC[n] + '</g></svg>';
  }

  const badge3 = '<svg class="ic" viewBox="0 0 40 40" width="40" height="40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="' + MINT + '" stroke="' + L + '" stroke-width="2"/><text x="20" y="27" text-anchor="middle" font-size="20" font-weight="800" fill="' + L + '" font-family="system-ui,sans-serif">3</text></svg>';

  function scene(name) {
    const S = {
      welcome: [icon('spark', 28), pig({ face: 'happy', size: 150 }), icon('spark', 22)],
      wishEmpty: [pig({ size: 130, pose: 'hug' })],
      coolEmpty: [icon('hourglass', 38), pig({ size: 110 })],
      coolReady: [icon('hourglassDone', 44), pig({ face: 'think', size: 100 })],
      orderEmpty: [pig({ size: 110, coin: false }), icon('box', 40)],
      goneEmpty: [pig({ size: 110 }), icon('heart', 36)],
      doneEmpty: [icon('box', 40), pig({ size: 110 }), icon('spark', 22)],
      closedEmpty: [pig({ face: 'sad', size: 110, coin: false }), icon('cloud', 40)],
      rules: [pig({ size: 110 }), icon('book', 40)],
      reviewDone: [icon('spark', 20), pig({ face: 'content', size: 130, pose: 'pat' }), icon('spark', 26)],
      sigh: [pig({ face: 'sigh', size: 120 })],
      finalDone: [icon('spark', 24), pig({ face: 'happy', size: 120 }), badge3],
      notYet: [pig({ size: 104 }), icon('calendar', 38)]
    };
    return '<div class="scene">' + (S[name] || []).join('') + '</div>';
  }

  window.ART = { pig: pig, icon: icon, scene: scene };
})();
