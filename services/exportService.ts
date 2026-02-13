import * as docx from 'docx';
import { Project, FloorPlanArea, Observation } from '../types';
import { base64ToBytes } from '../utils/fileProcessing';

const generateAnnotatedMapBytes = async (area: FloorPlanArea): Promise<Uint8Array | null> => {
  const img = new Image();
  img.src = area.image;
  await new Promise((resolve) => {
    img.onload = resolve;
  });

  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(img, 0, 0);

  area.observations.forEach((obs) => {
    const px = (obs.x / 100) * canvas.width;
    const py = (obs.y / 100) * canvas.height;

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate((obs.angle * Math.PI) / 180);

    ctx.beginPath();
    ctx.moveTo(0, -25);
    ctx.lineTo(15, 0);
    ctx.lineTo(-15, 0);
    ctx.closePath();
    ctx.fillStyle = '#2563eb';
    ctx.fill();

    ctx.restore();

    ctx.beginPath();
    ctx.arc(px, py, 14, 0, 2 * Math.PI);
    ctx.fillStyle = '#1e40af';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px Inter';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(obs.seqNumber.toString(), px, py);
  });

  const base64 = canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
};

export const exportProjectToWord = async (project: Project): Promise<void> => {
  const children: any[] = [
    new docx.Paragraph({
      children: [
        new docx.TextRun({
          text: 'PlanTag Site Survey Report',
          bold: true,
          size: 40,
          color: '1E40AF',
        }),
      ],
      alignment: docx.AlignmentType.CENTER,
      spacing: { after: 400 },
    }),
    new docx.Paragraph({
      children: [
        new docx.TextRun({
          text: `Project: ${project.name}`,
          bold: true,
          size: 28,
        }),
      ],
    }),
    new docx.Paragraph({
      children: [
        new docx.TextRun({
          text: `Generated: ${new Date().toLocaleString()}`,
          size: 20,
          italics: true,
        }),
      ],
      spacing: { after: 600 },
    }),
  ];

  for (const area of project.areas) {
    children.push(
      new docx.Paragraph({
        children: [
          new docx.TextRun({
            text: `Area: ${area.name}`,
            bold: true,
            size: 24,
          }),
        ],
        spacing: { before: 400, after: 200 },
      })
    );

    const map = await generateAnnotatedMapBytes(area);
    if (map) {
      children.push(
        new docx.Paragraph({
          children: [
            new docx.ImageRun({
              data: map,
              transformation: { width: 550, height: 412 },
              type: 'jpg',
            }),
          ],
          alignment: docx.AlignmentType.CENTER,
          spacing: { after: 400 },
        })
      );
    }

    for (const obs of area.observations) {
      children.push(
        new docx.Paragraph({
          children: [
            new docx.TextRun({
              text: `OBS-${obs.id.slice(0, 4).toUpperCase()} | Key #${obs.seqNumber}`,
              bold: true,
              size: 22,
            }),
          ],
          spacing: { before: 200 },
        })
      );

      children.push(
        new docx.Paragraph({
          children: [
            new docx.TextRun({
              text: `Notes: ${obs.notes || 'N/A'}`,
            }),
          ],
        })
      );

      if (obs.photo) {
        const bytes = base64ToBytes(obs.photo);
        children.push(
          new docx.Paragraph({
            children: [
              new docx.ImageRun({
                data: bytes,
                transformation: { width: 450, height: 338 },
                type: 'jpg',
              }),
            ],
            alignment: docx.AlignmentType.CENTER,
          })
        );
      }
    }

    children.push(
      new docx.Paragraph({
        children: [new docx.PageBreak()],
      })
    );
  }

  const doc = new docx.Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 720,
              right: 720,
              bottom: 720,
              left: 720,
            },
          },
        },
        children: children as any,
      },
    ],
  });

  const blob = await docx.Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${project.name.replace(/\s+/g, '_')}_Report.docx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};
