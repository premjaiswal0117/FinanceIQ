import React, { useRef, useState } from 'react';
import {
  X,
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Download,
  Loader2,
  ArrowRight,
  HelpCircle,
  Eye,
  RefreshCw
} from 'lucide-react';
import { importTransactionsBulk } from '../../api/financeApi';

import { inspectStatement, parseStatement } from '../../utils/statementCsv';

const columnLabels = {
  date: 'Transaction date', description: 'Description', debit: 'Debit / money out',
  credit: 'Credit / money in', amount: 'Single amount', type: 'Credit / debit indicator',
  category: 'Category', payment_mode: 'Payment method', location: 'Location'
};
const separators = [[',', 'Comma'], [';', 'Semicolon'], ['\t', 'Tab'], ['|', 'Pipe']];

async function readStatementFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

export function ImportCSVModal({ isOpen, onClose, onImportSuccess, readOnly = false }) {
  const fileInputRef = useRef(null);

  const [step, setStep] = useState('upload');
  const [statement, setStatement] = useState(null);
  const [format, setFormat] = useState({ dateOrder: 'auto', decimalMark: '.', amountConvention: 'auto' });
  const [fileName, setFileName] = useState('');
  const [detectedColumns, setDetectedColumns] = useState({});
  const [parsedTransactions, setParsedTransactions] = useState([]);
  const [skippedRowsCount, setSkippedRowsCount] = useState(0);
  const [parseError, setParseError] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);

  if (!isOpen) return null;

  const reset = () => {
    setStep('upload');
    setStatement(null);
    setFileName('');
    setDetectedColumns({});
    setParsedTransactions([]);
    setSkippedRowsCount(0);
    setParseError('');
    setIsImporting(false);
    setImportResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = () => {
    if (isImporting) return;
    reset();
    onClose();
  };

  const processCSVContent = (text, options) => {
    const { transactions, skipped, detectedColumns } = parseStatement(text, options);
    setDetectedColumns(detectedColumns);
    setParsedTransactions(transactions);
    setSkippedRowsCount(skipped);
    setStep('preview');
  };

  const changeLayout = (options) => {
    try {
      const layout = inspectStatement(statement.text, options);
      setStatement({ text: statement.text, layout });
      setParseError('');
    } catch (err) {
      setParseError(err.message);
    }
  };

  const previewMappedStatement = () => {
    try {
      const { delimiter, headerRow, mapping } = statement.layout;
      setParseError('');
      processCSVContent(statement.text, { delimiter, headerRow, mapping, ...format });
    } catch (err) {
      setParseError(err.message);
    }
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setParseError('');

    if (!file.name.toLowerCase().endsWith('.csv')) {
      setParseError('Please upload a valid .csv file.');
      return;
    }

    try {
      const text = await readStatementFile(file);
      const layout = inspectStatement(text);
      const options = { dateOrder: 'auto', decimalMark: '.', amountConvention: 'auto' };
      setStatement({ text, layout });
      setFormat(options);
      setStep('mapping');
      if (layout.delimiter === ',' && layout.headerRow === 0) processCSVContent(text, options);
    } catch (err) {
      setParseError(err.message || 'Failed to parse CSV file.');
    }
  };

  const handleConfirmImport = async () => {
    if (readOnly || isImporting || parsedTransactions.length === 0) return;

    setIsImporting(true);
    setParseError('');

    try {
      const res = await importTransactionsBulk(parsedTransactions);
      setImportResult(res);
      setStep('result');
      if (res.imported > 0 && onImportSuccess) {
        await onImportSuccess();
      }
    } catch (err) {
      setParseError(err.message || 'Import failed. Please check network connection or file format.');
    } finally {
      setIsImporting(false);
    }
  };

  const downloadSampleBankCSV = () => {
    const sample = [
      'Date,Narration,Withdrawal (Debit),Deposit (Credit),Closing Balance',
      '15/09/2026,SWIGGY BANGALORE,450.00,,12450.00',
      '16/09/2026,MONTHLY SALARY CREDIT,,55000.00,67450.00',
      '17/09/2026,UBER RIDE INDIA,240.00,,67210.00',
      '18/09/2026,BLINKIT GROCERIES,1150.00,,66060.00',
      '19/09/2026,NETFLIX SUBSCRIPTION,649.00,,65411.00'
    ].join('\n');

    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'financeiq_sample_bank_statement.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
        background: 'rgba(2, 6, 23, 0.85)',
        backdropFilter: 'blur(14px)'
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="statement-import-title"
        onKeyDown={(event) => {
          if (event.key === 'Escape') handleClose();
        }}
        className="glass-card animate-fade-in"
        style={{
          width: '100%',
          maxWidth: '680px',
          maxHeight: '90vh',
          overflowY: 'auto',
          padding: '2rem',
          borderRadius: '24px',
          border: '1px solid rgba(255,255,255,0.12)',
          boxShadow: '0 30px 90px rgba(0,0,0,0.75)'
        }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '1rem',
            marginBottom: '1.5rem'
          }}
        >
          <div style={{ display: 'flex', gap: '0.85rem' }}>
            <div
              style={{
                width: '46px',
                height: '46px',
                borderRadius: '14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'linear-gradient(135deg, #06b6d4, #6366f1)',
                boxShadow: '0 10px 30px rgba(6,182,212,0.25)'
              }}
            >
              <FileSpreadsheet size={24} color="#ffffff" />
            </div>

            <div>
              <h2
                id="statement-import-title"
                style={{
                  margin: 0,
                  color: '#ffffff',
                  fontSize: '1.4rem',
                  fontWeight: 800
                }}
              >
                Bank Statement CSV Import
              </h2>
              <p
                style={{
                  margin: '4px 0 0',
                  color: 'var(--text-muted)',
                  fontSize: '0.82rem'
                }}
              >
                Upload flexible bank export CSVs with automatic column and category detection
              </p>
            </div>
          </div>

          <button
            type="button"
            className="icon-btn"
            onClick={handleClose}
            aria-label="Close CSV import"
            autoFocus
            disabled={isImporting}
          >
            <X size={18} />
          </button>
        </div>

        {/* Error Banner */}
        {parseError && (
          <div
            style={{
              display: 'flex',
              gap: '0.65rem',
              alignItems: 'flex-start',
              padding: '0.85rem 1.1rem',
              borderRadius: '12px',
              background: 'rgba(244,63,94,0.12)',
              border: '1px solid rgba(244,63,94,0.3)',
              color: '#fb7185',
              fontSize: '0.85rem',
              marginBottom: '1.25rem'
            }}
          >
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>{parseError}</span>
          </div>
        )}

        {/* STEP 1: UPLOAD */}
        {step === 'upload' && (
          <div>
            <div
              style={{
                padding: '2rem 1.5rem',
                borderRadius: '18px',
                border: '2px dashed rgba(129,140,248,0.4)',
                background: 'rgba(99,102,241,0.04)',
                textAlign: 'center',
                marginBottom: '1.25rem',
                cursor: 'pointer',
                transition: 'border-color 0.2s'
              }}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload
                size={34}
                style={{ color: '#818cf8', marginBottom: '0.75rem' }}
              />

              <div
                style={{
                  color: '#f8fafc',
                  fontWeight: 700,
                  fontSize: '1rem',
                  marginBottom: '0.35rem'
                }}
              >
                Select your Bank CSV file
              </div>

              <p
                style={{
                  color: 'var(--text-muted)',
                  fontSize: '0.8rem',
                  maxWidth: '420px',
                  margin: '0 auto 1.25rem'
                }}
              >
                Upload a statement from any bank. If its columns differ, you can map them before importing.
              </p>

              <button
                type="button"
                className="btn-primary"
                style={{ pointerEvents: 'none', margin: '0 auto' }}
              >
                Browse Files
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleFile}
                style={{ display: 'none' }}
              />
            </div>

            {/* Feature Callouts */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '0.75rem',
                marginBottom: '1.5rem'
              }}
            >
              <div
                style={{
                  padding: '0.75rem 1rem',
                  borderRadius: '12px',
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '0.78rem',
                  color: 'var(--text-secondary)'
                }}
              >
                <strong style={{ color: '#38bdf8', display: 'block', marginBottom: '2px' }}>
                  ✓ Debit & Credit Support
                </strong>
                Automatically maps withdrawals to Expenses and deposits to Income.
              </div>

              <div
                style={{
                  padding: '0.75rem 1rem',
                  borderRadius: '12px',
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '0.78rem',
                  color: 'var(--text-secondary)'
                }}
              >
                <strong style={{ color: '#34d399', display: 'block', marginBottom: '2px' }}>
                  ✓ Balance Protection
                </strong>
                Account balance columns are detected and excluded from transaction values.
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button
                type="button"
                onClick={downloadSampleBankCSV}
                className="btn-secondary"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  fontSize: '0.8rem'
                }}
              >
                <Download size={15} />
                Download Sample Bank Statement CSV
              </button>

              <button
                type="button"
                className="btn-secondary"
                onClick={handleClose}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {step === 'mapping' && statement && (
          <div>
            <h3>Map statement columns</h3>
            <p>Choose the date and either a single amount or separate debit and credit columns. Review the dates and values before importing. Two-digit years are interpreted as 2000–2099. Only import INR amounts.</p>
            <div className="statement-mapping-grid">
              <label>Separator
                <select value={statement.layout.delimiter} onChange={(e) => changeLayout({ delimiter: e.target.value })}>
                  {separators.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label>Header row (non-empty rows)
                <select value={statement.layout.headerRow} onChange={(e) => changeLayout({
                  delimiter: statement.layout.delimiter, headerRow: Number(e.target.value)
                })}>
                  {statement.layout.table.slice(0, Math.max(50, statement.layout.headerRow + 1)).map((row, index) => (
                    <option key={index} value={index}>{index + 1}: {row.slice(0, 3).join(' / ').slice(0, 90)}</option>
                  ))}
                </select>
              </label>
              {[
                ['dateOrder', 'Date order', [['auto', 'Auto (unambiguous dates only)'], ['dmy', 'Day / month / year'], ['mdy', 'Month / day / year']]],
                ['decimalMark', 'Decimal separator', [['.', 'Period (1,234.56)'], [',', 'Comma (1.234,56)']]],
                ['amountConvention', 'Single amount without a type', [['auto', 'Detect from sign and descriptions'], ['credit-positive', 'Positive = income'], ['debit-positive', 'Positive = expense']]]
              ].map(([key, label, choices]) => (
                <label key={key}>{label}
                  <select value={format[key]} onChange={(e) => setFormat({ ...format, [key]: e.target.value })}>
                    {choices.map(([value, title]) => <option key={value} value={value}>{title}</option>)}
                  </select>
                </label>
              ))}
              {Object.entries(columnLabels).map(([field, label]) => (
                <label key={field}>{label}
                  <select value={statement.layout.mapping[field]} onChange={(e) => setStatement({
                    ...statement,
                    layout: { ...statement.layout, mapping: { ...statement.layout.mapping, [field]: Number(e.target.value) } }
                  })}>
                    <option value={-1}>Skip column</option>
                    {statement.layout.headers.map((header, index) => (
                      <option key={index} value={index}>{index + 1}. {header || '(unnamed)'}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div className="statement-mapping-actions">
              <button type="button" className="btn-secondary" onClick={reset}>Choose another file</button>
              <button type="button" className="btn-primary" onClick={previewMappedStatement}>Preview import</button>
            </div>
          </div>
        )}

        {/* STEP 2: PREVIEW */}
        {step === 'preview' && (
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.85rem 1.1rem',
                borderRadius: '14px',
                background: 'rgba(16,185,129,0.1)',
                border: '1px solid rgba(16,185,129,0.25)',
                marginBottom: '1.25rem'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <CheckCircle2 size={20} color="#34d399" />
                <div>
                  <strong style={{ color: '#34d399', fontSize: '0.92rem' }}>
                    {parsedTransactions.length.toLocaleString()} transactions ready to import
                  </strong>
                  {skippedRowsCount > 0 && (
                    <div style={{ color: '#fbbf24', fontSize: '0.78rem', marginTop: '2px' }}>
                      {skippedRowsCount} {skippedRowsCount === 1 ? 'row' : 'rows'} skipped (check dates, amounts, transaction types, and currency)
                    </div>
                  )}
                </div>
              </div>

              <span
                style={{
                  fontSize: '0.75rem',
                  padding: '3px 8px',
                  borderRadius: '6px',
                  background: 'rgba(255,255,255,0.08)',
                  color: '#e2e8f0'
                }}
              >
                {fileName}
              </span>
            </div>

            {/* Detected Column Mapping */}
            <div
              style={{
                padding: '1rem',
                borderRadius: '14px',
                background: 'rgba(255,255,255,0.02)',
                border: '1px solid var(--border-subtle)',
                marginBottom: '1.25rem'
              }}
            >
              <div
                style={{
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  color: '#818cf8',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  marginBottom: '0.6rem'
                }}
              >
                Detected Column Mapping
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                  gap: '0.75rem',
                  fontSize: '0.78rem'
                }}
              >
                <div>
                  <span style={{ color: 'var(--text-muted)', display: 'block' }}>Date Column</span>
                  <strong style={{ color: '#ffffff' }}>{detectedColumns.date}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted)', display: 'block' }}>Amount Mapping</span>
                  <strong style={{ color: '#ffffff' }}>{detectedColumns.amount}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted)', display: 'block' }}>Description</span>
                  <strong style={{ color: '#ffffff' }}>{detectedColumns.description}</strong>
                </div>
                {detectedColumns.balanceIgnored && (
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block' }}>Balance (Ignored)</span>
                    <span style={{ color: '#fbbf24' }}>{detectedColumns.balanceIgnored}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Sample Table Preview */}
            <div style={{ marginBottom: '1.5rem' }}>
              <div
                style={{
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  color: 'var(--text-muted)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  marginBottom: '0.5rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem'
                }}
              >
                <Eye size={14} /> Sample Rows Preview (First 5)
              </div>

              <div
                style={{
                  overflowX: 'auto',
                  borderRadius: '12px',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                  <thead>
                    <tr style={{ background: 'rgba(255,255,255,0.04)', textAlign: 'left' }}>
                      <th style={{ padding: '8px 12px', color: 'var(--text-muted)' }}>Date</th>
                      <th style={{ padding: '8px 12px', color: 'var(--text-muted)' }}>Type</th>
                      <th style={{ padding: '8px 12px', color: 'var(--text-muted)' }}>Category</th>
                      <th style={{ padding: '8px 12px', color: 'var(--text-muted)', textAlign: 'right' }}>Amount</th>
                      <th style={{ padding: '8px 12px', color: 'var(--text-muted)' }}>Description</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedTransactions.slice(0, 5).map((t, idx) => (
                      <tr key={idx} style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                        <td style={{ padding: '8px 12px', color: '#cbd5e1' }}>{t.date}</td>
                        <td style={{ padding: '8px 12px' }}>
                          <span
                            style={{
                              color: t.transaction_type === 'Income' ? '#34d399' : '#fb7185',
                              fontWeight: 700
                            }}
                          >
                            {t.transaction_type}
                          </span>
                        </td>
                        <td style={{ padding: '8px 12px', color: '#818cf8' }}>{t.category}</td>
                        <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 700, color: '#ffffff' }}>
                          ₹{t.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td
                          style={{
                            padding: '8px 12px',
                            color: 'var(--text-muted)',
                            maxWidth: '180px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {t.notes}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setParseError('');
                  setStep('mapping');
                }}
                disabled={isImporting}
              >
                Adjust columns or format
              </button>

              <button
                type="button"
                className="btn-primary"
                onClick={handleConfirmImport}
                disabled={readOnly || isImporting}
                title={readOnly ? 'Sign in to your account to import transactions' : undefined}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  minWidth: '170px',
                  justifyContent: 'center'
                }}
              >
                {isImporting ? (
                  <>
                    <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} />
                    Importing...
                  </>
                ) : (
                  <>
                    <Upload size={16} />
                    Confirm & Import {parsedTransactions.length.toLocaleString()}
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: RESULT */}
        {step === 'result' && (
          <div style={{ textAlign: 'center', padding: '1rem 0' }}>
            <div
              style={{
                width: '60px',
                height: '60px',
                borderRadius: '50%',
                background: 'rgba(16,185,129,0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 1.25rem',
                color: '#34d399'
              }}
            >
              {importResult?.imported > 0 ? <CheckCircle2 size={32} /> : <AlertCircle size={32} />}
            </div>

            <h3 style={{ margin: '0 0 0.5rem', color: '#ffffff', fontSize: '1.3rem', fontWeight: 800 }}>
              {importResult?.failed > 0
                ? (importResult.imported > 0 ? 'Import finished with errors' : 'Import failed')
                : (importResult?.imported > 0 ? 'Import complete' : 'No new transactions')}
            </h3>

            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', margin: '0 0 1.5rem' }}>
              {importResult?.imported > 0
                ? 'The imported rows were saved to your ledger.'
                : 'Your ledger has no new entries from this file.'}
            </p>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '0.75rem',
                padding: '1.25rem',
                borderRadius: '16px',
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid var(--border-subtle)',
                marginBottom: '1.5rem',
                textAlign: 'center'
              }}
            >
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Imported</span>
                <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#34d399', marginTop: '4px' }}>
                  {importResult?.imported || 0}
                </div>
              </div>

              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Skipped / Duplicates</span>
                <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#fbbf24', marginTop: '4px' }}>
                  {(importResult?.skipped || 0) + skippedRowsCount}
                </div>
              </div>

              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Failed</span>
                <div style={{ fontSize: '1.4rem', fontWeight: 800, color: (importResult?.failed > 0) ? '#fb7185' : '#94a3b8', marginTop: '4px' }}>
                  {importResult?.failed || 0}
                </div>
              </div>
            </div>

            {importResult?.errors?.length > 0 && (
              <ul role="status" className="import-errors">
                {importResult.errors.map((message) => <li key={message}>{message}</li>)}
              </ul>
            )}

            <button
              type="button"
              className="btn-primary"
              onClick={handleClose}
              style={{ width: '100%' }}
            >
              Done & View Dashboard
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
