'use strict';

// --- Configuración y utilidades ---
const $ = id => document.getElementById(id);
const key = 'misfinanzas-v2';

const defaults = () => ({
    movimientos: [],
    metas: [],
    categorias: {
        Ingreso: ['Trabajo', 'Ventas', 'Propinas', 'Otros'],
        Egreso: ['Alimentación', 'Transporte', 'Estudios', 'Deporte', 'Entretenimiento', 'Servicios', 'Salud', 'Otros']
    },
    presupuesto: 0,
    tema: 'dark'
});

let data = defaults();
let edit = null;
let installPrompt = null;
let bloqueado = false;

const money = n => 'S/ ' + (n / 100).toLocaleString('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
});

const cents = v => Math.round(Number(v) * 100);
const id = () => Date.now() + '-' + Math.random().toString(36).slice(2);
const dateStr = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const validMoney = n => Number.isSafeInteger(n) && n >= 0 && n <= 9999999900;
const validDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s + 'T12:00:00').getTime());
const methods = ['Efectivo', 'Yape', 'Plin', 'Tarjeta', 'Sin especificar'];

// --- Validación y almacenamiento ---
function normalize(x) {
    if (!x || !Array.isArray(x.movimientos) || !Array.isArray(x.metas) || !x.categorias || !validMoney(x.presupuesto) || !['dark', 'light'].includes(x.tema)) {
        throw Error('Formato inválido');
    }
    for (const t of ['Ingreso', 'Egreso']) {
        if (!Array.isArray(x.categorias[t]) || !x.categorias[t].length || !x.categorias[t].every(c => typeof c === 'string' && c.trim())) {
            throw Error('Categorías inválidas');
        }
    }
    const ids = new Set();
    for (const m of x.movimientos) {
        if (!m || typeof m.id !== 'string' || ids.has(m.id) || !['Ingreso', 'Egreso'].includes(m.tipo) || typeof m.concepto !== 'string' || !m.concepto.trim() || !validMoney(m.monto) || m.monto === 0 || typeof m.categoria !== 'string' || !validDate(m.fecha) || !methods.includes(m.metodo)) {
            throw Error('Movimiento inválido');
        }
        ids.add(m.id);
        if (!m.categoria.trim()) throw Error('Categoría inválida');
    }
    ids.clear();
    for (const m of x.metas) {
        if (!m || typeof m.id !== 'string' || ids.has(m.id) || typeof m.nombre !== 'string' || !m.nombre.trim() || !validMoney(m.objetivo) || !m.objetivo || !validMoney(m.ahorrado)) {
            throw Error('Meta inválida');
        }
        ids.add(m.id);
    }
    return x;
}

try {
    const raw = localStorage.getItem(key);
    if (raw) {
        data = normalize(JSON.parse(raw));
    } else {
        const old = JSON.parse(localStorage.getItem('movimientos') || '[]');
        data.movimientos = old.map(m => ({ ...m, metodo: 'Sin especificar' }));
        for (const m of data.movimientos) {
            if (data.categorias[m.tipo] && !data.categorias[m.tipo].includes(m.categoria)) data.categorias[m.tipo].push(m.categoria);
        }
        normalize(data);
        localStorage.setItem(key, JSON.stringify(data));
    }
} catch (e) {
    bloqueado = true;
    alert('No se pudieron leer o migrar los datos. No se sobrescribirán. ' + e.message);
}

function commit(fn) {
    if (bloqueado) {
        alert('Almacenamiento bloqueado. Restaura una copia válida.');
        return false;
    }
    const next = JSON.parse(JSON.stringify(data));
    try {
        fn(next);
        normalize(next);
        localStorage.setItem(key, JSON.stringify(next));
        data = next;
        render();
        $('estado').textContent = 'Cambios guardados.';
        return true;
    } catch (e) {
        alert('No se guardaron los cambios: ' + e.message);
        return false;
    }
}

// --- Helpers de DOM y navegación ---
function node(tag, text, cls) {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    if (cls) e.className = cls;
    return e;
}

function button(text, fn) {
    const b = node('button', text, 'secondary');
    b.type = 'button';
    b.onclick = fn;
    return b;
}

function page(p) {
    document.querySelectorAll('.page').forEach(e => e.hidden = e.id !== p);
    document.querySelectorAll('nav button').forEach(b => b.classList.toggle('active', b.dataset.page === p));
    window.scrollTo(0, 0);
}

document.querySelectorAll('[data-page]').forEach(b => b.onclick = () => page(b.dataset.page));
document.querySelectorAll('[data-new]').forEach(b => b.onclick = () => openForm(b.dataset.new));

// --- Formulario de movimientos ---
function cats(selected) {
    const categorias = [...data.categorias[$('tipo').value]];
    if (selected && !categorias.includes(selected)) categorias.push(selected);
    $('categoria').replaceChildren(...categorias.map(c => new Option(c, c)));
    if (selected) $('categoria').value = selected;
}

$('tipo').onchange = () => cats();

function openForm(tipo, m) {
    edit = m?.id || null;
    $('tituloRegistro').textContent = m ? 'Editar movimiento' : 'Nuevo movimiento';
    $('tipo').value = tipo;
    cats(m?.categoria);
    $('concepto').value = m?.concepto || '';
    $('monto').value = m ? m.monto / 100 : '';
    $('fecha').value = m?.fecha || dateStr(new Date());
    $('metodo').value = m?.metodo || 'Efectivo';
    page('registro');
}

$('formulario').onsubmit = e => {
    e.preventDefault();
    const m = {
        id: edit || id(),
        tipo: $('tipo').value,
        concepto: $('concepto').value.trim(),
        monto: cents($('monto').value),
        categoria: $('categoria').value,
        metodo: $('metodo').value,
        fecha: $('fecha').value
    };
    if (commit(d => {
        if (edit) d.movimientos = d.movimientos.map(x => x.id === edit ? m : x);
        else d.movimientos.push(m);
    })) {
        edit = null;
        page('inicio');
    }
};

// --- Filtros, cálculos y listados ---
function period(list, p) {
    const now = new Date();
    const today = dateStr(now);
    let start = today;
    let end = today;
    if (p === 'todos') return list;
    if (p === 'semana') {
        const a = new Date(now);
        a.setDate(a.getDate() - (a.getDay() + 6) % 7);
        start = dateStr(a);
        a.setDate(a.getDate() + 6);
        end = dateStr(a);
    }
    if (p === 'mes') {
        start = dateStr(new Date(now.getFullYear(), now.getMonth(), 1));
        end = dateStr(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    }
    if (p === 'anio') {
        start = now.getFullYear() + '-01-01';
        end = now.getFullYear() + '-12-31';
    }
    return list.filter(m => m.fecha >= start && m.fecha <= end);
}

function totals(list) {
    return ['Ingreso', 'Egreso'].map(t => list.filter(m => m.tipo === t).reduce((s, m) => s + m.monto, 0));
}

function sorted(list) {
    return [...list].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id));
}

function history() {
    return sorted(period(data.movimientos, $('periodo').value).filter(m => $('filtro').value === 'Todos' || m.tipo === $('filtro').value));
}

function list(el, items) {
    el.replaceChildren();
    if (!items.length) el.append(node('p', 'Sin movimientos.'));
    for (const m of items) {
        const row = node('div', undefined, 'mov');
        const detail = node('div', undefined, 'detalle');
        detail.append(node('strong', m.concepto), node('small', m.fecha + ' · ' + m.categoria + ' · ' + m.metodo));
        row.append(
            detail,
            node('strong', (m.tipo === 'Ingreso' ? '+' : '−') + money(m.monto), m.tipo === 'Ingreso' ? 'green' : 'red'),
            button('Editar', () => openForm(m.tipo, m)),
            button('Eliminar', () => {
                if (confirm('¿Eliminar movimiento?')) commit(d => d.movimientos = d.movimientos.filter(x => x.id !== m.id));
            })
        );
        el.append(row);
    }
}

function bar(el, p, color) {
    const track = node('div', undefined, 'track');
    const fill = node('div', undefined, 'fill');
    fill.style.width = Math.max(0, Math.min(100, p)) + '%';
    if (color) fill.style.background = color;
    track.append(fill);
    el.append(track);
}

// --- Reportes ---
function reports() {
    const items = period(data.movimientos, $('periodoReporte').value);
    const [i, e] = totals(items);
    const groups = new Map();

    for (const m of items) {
        if (m.tipo === 'Egreso') groups.set(m.categoria, (groups.get(m.categoria) || 0) + m.monto);
    }

    const colors = ['#60a5fa', '#34d399', '#fbbf24', '#c084fc', '#fb7185', '#22d3ee'];
    let offset = 0;
    const segments = [];
    $('leyenda').replaceChildren();

    [...groups].sort((a, b) => b[1] - a[1]).forEach(([c, v], j) => {
        const color = colors[j % colors.length];
        const p = v / e * 100;
        segments.push(`${color} ${offset}% ${offset + p}%`);
        offset += p;

        const row = node('div', undefined, 'legend');
        const label = node('span');
        const dot = node('i', undefined, 'dot');
        dot.style.background = color;
        label.append(dot, document.createTextNode(c));
        row.append(label, node('span', money(v) + ' · ' + p.toFixed(1) + '%'));
        $('leyenda').append(row);
    });

    const donut = node('div', undefined, 'donut');
    donut.style.background = e ? 'conic-gradient(' + segments.join(',') + ')' : 'var(--bg)';
    donut.append(node('span', money(e)));
    $('circular').replaceChildren(donut);

    const b = $('barras');
    b.replaceChildren();
    const max = Math.max(i, e, 1);
    b.append(node('p', 'Ingresos: ' + money(i)));
    bar(b, i / max * 100, '#34d399');
    b.append(node('p', 'Egresos: ' + money(e)));
    bar(b, e / max * 100, '#fb7185');
}

// --- Metas y ajustes ---
function goals() {
    const el = $('listaMetas');
    el.replaceChildren();
    for (const m of data.metas) {
        const a = node('article');
        a.append(node('h3', m.nombre), node('p', money(m.ahorrado) + ' / ' + money(m.objetivo)));
        bar(a, m.ahorrado / m.objetivo * 100);
        a.append(
            button('Actualizar ahorro', () => {
                const v = prompt('Total ahorrado actual en soles:', m.ahorrado / 100);
                if (v === null || !v.trim()) return;
                const n = cents(v);
                if (!validMoney(n)) return alert('Monto inválido');
                commit(d => d.metas.find(x => x.id === m.id).ahorrado = n);
            }),
            button('Eliminar', () => {
                if (confirm('¿Eliminar meta?')) commit(d => d.metas = d.metas.filter(x => x.id !== m.id));
            })
        );
        el.append(a);
    }
}

$('formMeta').onsubmit = e => {
    e.preventDefault();
    if (commit(d => d.metas.push({
        id: id(),
        nombre: $('nombreMeta').value.trim(),
        objetivo: cents($('objetivo').value),
        ahorrado: 0
    }))) e.target.reset();
};

$('formPresupuesto').onsubmit = e => {
    e.preventDefault();
    commit(d => d.presupuesto = cents($('limite').value));
};

$('formCategoria').onsubmit = e => {
    e.preventDefault();
    const t = $('tipoCat').value;
    const c = $('nombreCat').value.trim();
    if (!c || data.categorias[t].some(x => x.toLowerCase() === c.toLowerCase())) return alert('Categoría vacía o repetida');
    if (commit(d => d.categorias[t].push(c))) $('nombreCat').value = '';
};

$('tema').onclick = () => commit(d => d.tema = d.tema === 'dark' ? 'light' : 'dark');

// --- Administración de categorías ---
function eliminarCategoria(tipo, categoria) {
    if (data.categorias[tipo].length <= 1) {
        return alert('Debe existir al menos una categoría por tipo.');
    }
    if (!confirm('¿Eliminar la categoría "' + categoria + '"? Los movimientos anteriores se conservarán.')) return;
    commit(d => {
        d.categorias[tipo] = d.categorias[tipo].filter(c => c !== categoria);
    });
}

function mostrarCategorias() {
    const lista = $('listaCat');
    lista.replaceChildren();
    for (const tipo of ['Ingreso', 'Egreso']) {
        lista.append(node('h3', tipo === 'Ingreso' ? 'Ingresos' : 'Egresos', 'tituloCategoria'));
        for (const categoria of data.categorias[tipo]) {
            const fila = node('div', undefined, 'filaCategoria');
            const eliminar = button('Eliminar', () => eliminarCategoria(tipo, categoria));
            eliminar.className = 'btnEliminar';
            eliminar.disabled = data.categorias[tipo].length <= 1;
            fila.append(node('span', categoria), eliminar);
            lista.append(fila);
        }
    }
}

// --- Renderizado general ---
function render() {
    document.documentElement.dataset.theme = data.tema;
    const [i, e] = totals(data.movimientos);
    $('saldo').textContent = money(i - e);
    $('ingresos').textContent = money(i);
    $('egresos').textContent = money(e);

    list($('recientes'), sorted(data.movimientos).slice(0, 4));
    list($('lista'), history());
    reports();
    goals();

    $('limite').value = data.presupuesto / 100;
    const p = $('presumen');
    const spent = totals(period(data.movimientos, 'mes'))[1];
    p.replaceChildren(node('p', 'Gastado: ' + money(spent)));

    if (data.presupuesto) {
        p.append(node('p', 'Límite: ' + money(data.presupuesto)));
        bar(p, spent / data.presupuesto * 100, spent >= data.presupuesto ? '#fb7185' : '#60a5fa');
        p.append(node('p', spent >= data.presupuesto ? '⚠ Límite alcanzado o superado' : spent >= data.presupuesto * .8 ? '⚠ Has utilizado al menos el 80%' : 'Disponible: ' + money(data.presupuesto - spent)));
    } else {
        p.append(node('p', 'Sin límite configurado'));
    }

    mostrarCategorias();
}

for (const k of ['periodo', 'filtro']) $(k).onchange = () => list($('lista'), history());
$('periodoReporte').onchange = reports;

// --- Exportación, copias de seguridad y PWA ---
function download(name, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = node('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$('csv').onclick = () => {
    const esc = v => '"' + String(v).replace(/^[\s]*[=+\-@]/, "'$&").replace(/"/g, '""') + '"';
    download(
        'movimientos.csv',
        '\ufeff' + ['Fecha;Tipo;Concepto;Categoria;Metodo;Monto', ...history().map(m => [m.fecha, m.tipo, m.concepto, m.categoria, m.metodo, (m.monto / 100).toFixed(2)].map(esc).join(';'))].join('\r\n'),
        'text/csv;charset=utf-8'
    );
};

$('backup').onclick = () => {
    if (bloqueado) return alert('Datos no disponibles');
    download('misfinanzas-' + dateStr(new Date()) + '.json', JSON.stringify(data, null, 2), 'application/json');
};

$('restore').onchange = async e => {
    try {
        const file = e.target.files[0];
        if (!file) return;
        if (file.size > 10000000) throw Error('Archivo demasiado grande');
        const next = normalize(JSON.parse(await file.text()));
        if (!confirm('¿Reemplazar todos los datos actuales?')) return;
        localStorage.setItem(key, JSON.stringify(next));
        data = next;
        bloqueado = false;
        render();
        alert('Copia restaurada');
    } catch (err) {
        alert('No se restauró: ' + err.message);
    } finally {
        e.target.value = '';
    }
};

window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    installPrompt = e;
});

$('instalar').onclick = async () => {
    if (installPrompt) {
        await installPrompt.prompt();
        installPrompt = null;
    } else {
        $('ayudaInstalar').textContent = 'Android: menú de Chrome → Instalar aplicación. iPhone: Safari → Compartir → Añadir a pantalla de inicio. Usa una dirección HTTPS.';
    }
};

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(console.error);

render();
page('inicio');
