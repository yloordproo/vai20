document.addEventListener("DOMContentLoaded", () => {
  const burguer = document.getElementById('burguer');
  const menu = document.querySelector('.guias');

  if(burguer && menu){

    const toggleMenu = () => {
      const aberto = menu.classList.toggle('is-open');
      burguer.setAttribute('aria-expanded', aberto);
    };

    burguer.addEventListener('click', toggleMenu);

    // Clicou num link → fecha
    menu.addEventListener('click', (e) => {
      if(e.target.closest('a')){
        menu.classList.remove('is-open');
        burguer.setAttribute('aria-expanded', 'false');
      }
    });

    // Clicou fora → fecha
    document.addEventListener('click', (e) => {
      if(!menu.classList.contains('is-open')) return;
      const clicouFora = !menu.contains(e.target) && !burguer.contains(e.target);
      if(clicouFora){
        menu.classList.remove('is-open');
        burguer.setAttribute('aria-expanded', 'false');
      }
    });

    // Aperta ESC → fecha
    document.addEventListener('keydown', (e) => {
      if(e.key === 'Escape'){
        menu.classList.remove('is-open');
        burguer.setAttribute('aria-expanded', 'false');
      }
    });

  }
});



/*------------barra de pesquisa - arrastamento*/
(function () {
  const box   = document.getElementById('searchBox');  // <form>
  const input = document.getElementById('dragInput');  // arrasta
  const btn   = document.getElementById('searchBtn');  // pesquisa

  /* ============ Utils ============ */

  const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

  // remove marcas anteriores
  function clearHighlights(root = document.body) {
    const hits = root.querySelectorAll('mark.search-hit, span.search-hit');
    hits.forEach(hit => {
      const parent = hit.parentNode;
      parent.replaceChild(document.createTextNode(hit.textContent), hit);
      parent.normalize();
    });
  }

  // remove diacríticos (acentos) e normaliza caixa
  function stripDiacritics(str) {
    // NFD separa base + acentos; removemos acentos (categoria Diacritic)
    return str
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase();
  }

  /* ============ Busca (acentos-insensível) ============ */
  function highlightAll(termRaw) {
    const term = stripDiacritics(termRaw.trim());
    if (!term) { clearHighlights(); return 0; }

    clearHighlights();

    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: (node) => {
          const p = node.parentElement;
          if (!p) return NodeFilter.FILTER_REJECT;
          if (p.closest('.search-floating')) return NodeFilter.FILTER_REJECT; // ignora a própria barra
          const tag = p.tagName;
          if (['SCRIPT','STYLE','NOSCRIPT'].includes(tag)) return NodeFilter.FILTER_REJECT;
          if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    let count = 0;
    const nodes = [];
    let n;
    while ((n = walker.nextNode())) nodes.push(n);

    nodes.forEach(node => {
      const original = node.nodeValue;
      const base     = stripDiacritics(original);

      // mapa de índices: posição no texto "base" -> índice no "original"
      const map = [];
      {
        let basePos = 0;
        for (let i = 0; i < original.length; i++) {
          const chBase = stripDiacritics(original[i]);
          if (chBase.length === 0) continue; // caractere que vira nada (raro)
          for (let k = 0; k < chBase.length; k++) {
            map[basePos++] = i;
          }
        }
      }

      // encontra todas as ocorrências em 'base' (case/acentos-insensível)
      let idx = 0;
      const ranges = []; // pares [origStart, origEnd)
      while (true) {
        idx = base.indexOf(term, idx);
        if (idx === -1) break;
        const baseStart = idx;
        const baseEnd   = idx + term.length;

        const origStart = map[baseStart];
        const origEnd   = (map[baseEnd - 1] ?? (original.length - 1)) + 1;

        if (origStart != null && origEnd != null && origEnd > origStart) {
          ranges.push([origStart, origEnd]);
          count++;
        }
        idx = baseEnd; // continua depois do match
      }

      if (!ranges.length) return;

      // monta fragmento com <mark> preservando o texto original
      const frag = document.createDocumentFragment();
      let last = 0;
      for (const [s, e] of ranges) {
        if (s > last) frag.appendChild(document.createTextNode(original.slice(last, s)));
        const mark = document.createElement('mark');
        mark.className = 'search-hit';
        mark.textContent = original.slice(s, e);
        frag.appendChild(mark);
        last = e;
      }
      if (last < original.length) frag.appendChild(document.createTextNode(original.slice(last)));

      node.parentNode.replaceChild(frag, node);
    });

    // rola até a primeira ocorrência
    const first = document.querySelector('.search-hit');
    if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });

    // remove destaque após 2s
    setTimeout(() => clearHighlights(), 2000);

    return count;
  }

  function runSearch() {
    const termRaw = input.value;
    const total = highlightAll(termRaw);
    box.title = total ? `${total} resultado(s)` : 'Nenhum resultado';
  }

  // submit/click executam a busca
  box.addEventListener('submit', (e) => { e.preventDefault(); runSearch(); });
  btn.addEventListener('click',  (e) => { e.preventDefault(); e.stopPropagation(); runSearch(); });
  // impede que um toque/clique na lupa dispare drag
  btn.addEventListener('pointerdown', (e) => { e.stopPropagation(); });

  /* ============ Arrasto (input) – desktop + mobile ============ */
  let startX=0, startY=0;
  let baseTX=0, baseTY=0;
  let curTX=0,  curTY=0;
  let rectStart=null;
  let dragging=false;
  let isTouch=false;
  const THRESHOLD = 4; // px

  function setTranslate(x, y) {
    box.style.setProperty('--tx', x + 'px');
    box.style.setProperty('--ty', y + 'px');
    box.style.transform = `translate(var(--tx, 0), var(--ty, 0))`;
  }

  function onStart(e) {
    // só inicia se começou no input (não na lupa)
    if (e.target !== input) return;

    isTouch = e.pointerType === 'touch';
    startX = e.clientX;
    startY = e.clientY;

    rectStart = box.getBoundingClientRect();
    baseTX = parseFloat(box.dataset.tx || '0');
    baseTY = parseFloat(box.dataset.ty || '0');

    dragging = false;
    box.style.transition = 'none';

    try { input.setPointerCapture(e.pointerId); } catch(_) {}
  }

  function onMove(e) {
    if (!rectStart) return;

    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    if (!dragging) {
      if (Math.abs(dx) < THRESHOLD && Math.abs(dy) < THRESHOLD) return;
      dragging = true;

      if (isTouch) input.blur();   // evita teclado no mobile
      e.preventDefault();          // bloqueia scroll durante drag
      document.body.style.userSelect = 'none';
    } else {
      e.preventDefault();
    }

    const minX = -(rectStart.left) + 8;
    const maxX = (window.innerWidth  - rectStart.right) - 8;
    const minY = -(rectStart.top) + 8;
    const maxY = (window.innerHeight - rectStart.bottom) - 8;

    curTX = clamp(baseTX + dx, minX, maxX);
    curTY = clamp(baseTY + dy, minY, maxY);

    setTranslate(curTX, curTY);
  }

  function onEnd(e) {
    if (!rectStart) return;

    try { input.releasePointerCapture(e.pointerId); } catch(_) {}
    document.body.style.userSelect = '';
    box.style.transition = 'transform .35s cubic-bezier(0.22, 1, 0.36, 1), box-shadow .3s ease';

    if (dragging) {
      box.dataset.tx = String(curTX || 0);
      box.dataset.ty = String(curTY || 0);
      box.classList.add('released');
      box.addEventListener('animationend', () => box.classList.remove('released'), { once: true });
    }

    rectStart = null;
    dragging = false;
  }

  // Pointer Events (mouse + touch)
  input.addEventListener('pointerdown', onStart);
  document.addEventListener('pointermove', onMove, { passive: false });
  document.addEventListener('pointerup', onEnd);
  document.addEventListener('pointercancel', onEnd);

  // posição inicial
  setTranslate(0, 0);
})();





//acessibilidade

// ======================= acessibilidade (âncora + arrasto, sem salvar posição) =======================
(() => {
  // ========= ELEMENTOS =========
  const btn   = document.getElementById('accessFloating');
  const menu  = document.getElementById('accessMenu');
  const inc   = document.getElementById('fontIncrease');
  const dec   = document.getElementById('fontDecrease');
  const color = document.getElementById('colorMode');

  if (!btn || !menu || !inc || !dec || !color) return;

  // ========= CONFIG =========
  // Tenta achar a barra de busca por estes seletores (ajuste/adicione o seu se precisar)
  const SEARCH_SELECTORS = ['#searching', '#searchBox', '.search', '.search-bar'];

  const PIN_GAP_Y  = 12;         // distância vertical acima da barra
  const PIN_GAP_X  = 0;          // distância horizontal encostando no lado direito da barra
  const DRAG_THRESHOLD = 6;      // px para diferenciar clique de arrasto

  // Persistências
  const LS_KEY_FONT = 'access.font';
  const LS_KEY_INV  = 'access.invert';

  // Controle de persistência da posição
  const PERSIST_POSITION = false; // << NÃO salvar posição entre recargas
  const LS_KEY_POS  = 'access.pos';
  if (!PERSIST_POSITION) localStorage.removeItem(LS_KEY_POS); // limpa qualquer posição antiga

  // ========= ARIA & ESTADO INICIAL =========
  btn.setAttribute('aria-haspopup', 'menu');
  btn.setAttribute('aria-controls', 'accessMenu');
  btn.setAttribute('aria-expanded', 'false');

  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', 'Opções de acessibilidade');
  menu.hidden = true;
  menu.dataset.open = 'false';
  inc.setAttribute('role', 'menuitem');
  dec.setAttribute('role', 'menuitem');
  color.setAttribute('role', 'menuitem');

  // ========= PERSISTÊNCIA (fonte e inversão) =========
  const savedFont = localStorage.getItem(LS_KEY_FONT);
  if (savedFont) document.documentElement.style.setProperty('--base-font', savedFont);

  if (localStorage.getItem(LS_KEY_INV) === '1') {
    document.documentElement.classList.add('access-invert');
  }

  // ========= HELPERS =========
  const clamp = (n, min, max) => Math.min(Math.max(n, min), max);

  function toggleMenu(open) {
    const willOpen = (typeof open === 'boolean') ? open : (menu.dataset.open !== 'true');
    menu.hidden = false;
    menu.dataset.open = willOpen ? 'true' : 'false';
    btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    positionMenuNearButton();

    if (!willOpen) {
      const onEnd = () => {
        if (menu.dataset.open !== 'true') menu.hidden = true;
        menu.removeEventListener('transitionend', onEnd);
      };
      menu.addEventListener('transitionend', onEnd);
    } else {
      setTimeout(() => inc.focus({preventScroll:true}), 30);
    }
  }

  function currentFontPercent() {
    const v = getComputedStyle(document.documentElement).getPropertyValue('--base-font').trim() || '100%';
    return parseFloat(v);
  }

  function setFontPercent(pct) {
    const val = clamp(pct, 80, 200);
    document.documentElement.style.setProperty('--base-font', val + '%');
    localStorage.setItem(LS_KEY_FONT, val + '%');
  }

  function positionMenuNearButton() {
    const bRect = btn.getBoundingClientRect();
    const mRect = menu.getBoundingClientRect();

    let left = bRect.right - mRect.width;
    let top  = bRect.top   - mRect.height - 10;

    if (top < 8) top = bRect.bottom + 10;
    if (left < 8) left = bRect.left;

    left = clamp(left, 8, window.innerWidth  - mRect.width  - 8);
    top  = clamp(top,  8, window.innerHeight - mRect.height - 8);

    Object.assign(menu.style, { left: left + 'px', top: top + 'px' });
  }

  // ========= POSIÇÃO INICIAL (ancorar perto da busca) =========
  function querySearchEl() {
    for (const sel of SEARCH_SELECTORS) {
      const el = document.querySelector(sel);
      if (el) return el;
    }
    return null;
  }

  const applyPos = (left, top) => {
    const r = btn.getBoundingClientRect();
    const maxLeft = window.innerWidth  - r.width  - 8;
    const maxTop  = window.innerHeight - r.height - 8;
    btn.style.position = 'fixed';
    btn.style.left  = clamp(left, 8, maxLeft) + 'px';
    btn.style.top   = clamp(top,  8, maxTop)  + 'px';
    btn.style.right = 'auto';
    btn.style.bottom= 'auto';
  };

  function pinNearSearch() {
    const target = querySearchEl();
    const bRect = btn.getBoundingClientRect();

    if (!target) {
      // Fallback se a barra não existir
      applyPos(window.innerWidth - bRect.width - 20, 100);
      return;
    }

    const tRect = target.getBoundingClientRect();
    const left = tRect.right - bRect.width - PIN_GAP_X;  // encosta no lado direito da barra
    const top  = tRect.top   - bRect.height - PIN_GAP_Y; // um pouco acima
    applyPos(left, top);
  }

  // Sempre começa ancorado perto da busca a cada reload
  pinNearSearch();

  // Em resize/scroll: reancora e mantém menu próximo
  function onViewportChange() {
    pinNearSearch(); // sem persistência, sempre reancora
    if (menu.dataset.open === 'true') positionMenuNearButton();
  }
  window.addEventListener('resize', onViewportChange);
  window.addEventListener('scroll',  onViewportChange, { passive: true });

  // ========= ARRASTO (ao pressionar) =========
  // Arrasta durante a sessão, mas NÃO salva posição ao recarregar
  let isDragging = false;
  let dragStart = { x: 0, y: 0, left: 0, top: 0 };

  function onPointerDown(e) {
    isDragging = false;
    const r = btn.getBoundingClientRect();
    dragStart = { x: e.clientX, y: e.clientY, left: r.left, top: r.top };
    try { btn.setPointerCapture(e.pointerId); } catch {}
  }

  function onPointerMove(e) {
    if (!btn.hasPointerCapture?.(e.pointerId)) return;

    const dx = e.clientX - dragStart.x;
    const dy = e.clientY - dragStart.y;

    if (!isDragging && Math.hypot(dx, dy) > DRAG_THRESHOLD) {
      isDragging = true;
      if (menu.dataset.open === 'true') toggleMenu(false);
    }

    if (isDragging) {
      e.preventDefault(); // evita scroll durante o arrasto
      applyPos(dragStart.left + dx, dragStart.top + dy);
    }
  }

  function onPointerUp(e) {
    if (btn.hasPointerCapture?.(e.pointerId)) btn.releasePointerCapture(e.pointerId);

    if (isDragging) {
      isDragging = false;
      // NÃO salvar posição (PERSIST_POSITION = false)
      return; // foi arrasto, não clique
    }

    // Clique verdadeiro
    toggleMenu();
  }

  btn.addEventListener('pointerdown', onPointerDown, { passive: true });
  btn.addEventListener('pointermove', onPointerMove);
  btn.addEventListener('pointerup',   onPointerUp);
  btn.addEventListener('pointercancel', onPointerUp);

  // ========= TECLADO, FECHAR FORA, ETC =========
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleMenu(); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu.dataset.open === 'true') toggleMenu(false);
  });
  document.addEventListener('pointerdown', (e) => {
    if (menu.dataset.open !== 'true') return;
    if (!menu.contains(e.target) && e.target !== btn) toggleMenu(false);
  });

  // ========= AÇÕES DO MENU =========
  inc.addEventListener('click', () => setFontPercent(currentFontPercent() + 10));
  dec.addEventListener('click', () => setFontPercent(currentFontPercent() - 10));
  color.addEventListener('click', () => {
    const el = document.documentElement;
    const enabled = el.classList.toggle('access-invert');
    localStorage.setItem(LS_KEY_INV, enabled ? '1' : '0');
  });

  // Evita rolagem acidental em mobile durante arrasto
  btn.addEventListener('touchmove', (e) => {
    if (isDragging) e.preventDefault();
  }, { passive: false });
})();

//ANIMACOES

//FUNDO - FIRTS SECTION
window.addEventListener('load', () => {
  document.querySelector('.box-inicio').classList.add('visivel')
})

window.addEventListener('load', () =>{
  document.querySelector('figure').classList.add('visivel')
})

window.addEventListener('load', () =>{
  document.querySelector('.text-inicio').classList.add('visivel')
})

//PROJETOS - SECOND SECTION

// Seleciona todos os elementos que terão o efeito
const elementos = document.querySelectorAll('.revela-scroll');

// Cria o observador — ele "ouve" quando o elemento entra na área visível da tela
const observer = new IntersectionObserver((entries, observer) => {
  entries.forEach((entry, index) => {
    // Se o elemento estiver visível no viewport...
    if (entry.isIntersecting) {
      // Aplica um atraso progressivo (300ms entre cada card)
      setTimeout(() => {
        entry.target.classList.add('visivel'); // adiciona a classe de animação
      }, index * 300);

      // Para de observar (evita repetir o efeito)
      observer.unobserve(entry.target);
    }
  });
}, {
  threshold: 0.5,             // só dispara quando ~50% do elemento está visível
  rootMargin: '0px 0px -40px' // ajuste fino pra não ativar muito cedo
});

// Começa a observar todos os elementos
elementos.forEach(el => observer.observe(el));