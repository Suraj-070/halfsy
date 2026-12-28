import { catName } from './category';
import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { convert, day, fmt } from './money';
import { byMonth } from './stats';

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function reportHtml({ month, expenses, home, rates, name, t }) {
  const stats = byMonth(expenses, home, rates)[month] || { total: 0, cats: {} };
  const rows = expenses.filter((e) => day(e.date).startsWith(month)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const line = (cells) => `<tr>${cells.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`;
  return `<!doctype html><meta charset="utf-8"><title>Halfsy ${month}</title>
<style>body{font-family:sans-serif;color:#14162A;margin:32px}h1{margin:0;color:#6A58F0}table{width:100%;border-collapse:collapse;margin-top:16px}td,th{border-bottom:1px solid #ddd;padding:6px;text-align:left}td:last-child,th:last-child{text-align:right}</style>
<h1>Halfsy</h1><p>${esc(name)} · ${month}</p><h2>${esc(t('spent'))}: ${esc(fmt(stats.total, home))}</h2>
<table>${Object.entries(stats.cats).sort((a, b) => b[1] - a[1]).map(([c, v]) => line([catName(c, t), fmt(v, home)])).join('')}</table>
<table><tr><th>${esc(t('date').split(' (')[0])}</th><th>${esc(t('note'))}</th><th>${esc(t('total'))}</th><th>${esc(t('myPart'))}</th></tr>
${rows.map((e) => { const v = convert(e.myShare, e.currency, home, e.rates || rates); return line([day(e.date), e.title, fmt(e.amount, e.currency), v === null ? fmt(e.myShare, e.currency) : fmt(v, home)]); }).join('')}</table>`;
}

export async function saveReport(html) {
  if (Platform.OS === 'web') {
    // Opens a page you can print or save as PDF.
    const w = window.open('', '_blank');
    if (!w) throw new Error('Allow pop-ups to get the report');
    w.document.write(html); w.document.close(); w.focus(); w.print();
    return;
  }
  const { uri } = await Print.printToFileAsync({ html });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
}
