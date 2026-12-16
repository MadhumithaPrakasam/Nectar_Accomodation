import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ExternalLink, Printer, X } from 'lucide-react';
import { Link } from 'react-router-dom';

export const QrCodeModal: React.FC<{
  roomNumber: string;
  buildingName: string;
  qrToken: string;
  onClose: () => void;
}> = ({ roomNumber, buildingName, qrToken, onClose }) => {
  const qrUrl = `${window.location.origin}/maintenance/qr/${qrToken}`;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 relative">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 text-slate-400 hover:text-slate-700"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            Room Maintenance QR Badge
          </p>
          <h3 className="text-xl font-bold text-slate-900 mt-1">Room {roomNumber}</h3>
          <p className="text-sm text-slate-500">{buildingName}</p>

          <div className="my-5 inline-flex p-4 bg-white border-2 border-slate-200 rounded-xl shadow-sm">
            <QRCodeSVG value={qrUrl} size={180} level="M" />
          </div>

          <p className="text-xs text-slate-500 mb-4">
            Scan with a phone camera to report plumbing, HVAC, or electrical issues directly for{' '}
            <span className="font-semibold text-slate-700">{roomNumber}</span>.
          </p>

          <div className="flex gap-2">
            <button
              onClick={() => window.print()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Printer className="w-4 h-4" /> Print
            </button>
            <Link
              to={`/maintenance/qr/${qrToken}`}
              onClick={onClose}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-brand-600 text-sm font-medium text-white hover:bg-brand-700"
            >
              <ExternalLink className="w-4 h-4" /> Open Form
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
