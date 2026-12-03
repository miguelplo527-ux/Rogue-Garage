import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';


export function exportToCSV(filename, headers, rows) {
  const escapeCell = (val) => {
    const str = val == null ? '' : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };
  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\n');

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportTableToPDF({
  title = 'Reporte Empresarial',
  subtitle = 'ROGUE GARAGE',
  filename = 'reporte',
  columns = [],
  rows = [],
  summaryText = '',
}) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  // Encabezado corporativo
  doc.setFillColor(29, 36, 48);
  doc.rect(0, 0, 297, 26, 'F');

  doc.setTextColor(200, 168, 116);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(subtitle, 14, 12);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.text(title, 14, 20);

  doc.setFontSize(9);
  doc.setTextColor(190, 198, 210);
  doc.text(`Generado: ${new Date().toLocaleString('es-CO')}`, 283, 12, { align: 'right' });

  autoTable(doc, {
    startY: 32,
    head: [columns],
    body: rows,
    theme: 'grid',
    headStyles: {
      fillColor: [29, 36, 48],
      textColor: [200, 168, 116],
      fontStyle: 'bold',
      fontSize: 9,
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [30, 35, 42],
    },
    alternateRowStyles: {
      fillColor: [245, 247, 250],
    },
    margin: { left: 14, right: 14 },
  });

  if (summaryText) {
    const finalY = (doc.lastAutoTable?.finalY || 40) + 10;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(29, 36, 48);
    doc.text(summaryText, 14, finalY);
  }

  doc.save(`${filename}.pdf`);
}