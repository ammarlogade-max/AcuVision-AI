import React, { useState } from 'react';
import { 
  X, Check, ShieldCheck, Zap, Building2, CreditCard, 
  QrCode, Download, CheckCircle2, Sparkles, FileText, Phone
} from 'lucide-react';
import { AppLanguage, TRANSLATIONS, speakNotification } from '../utils/language.ts';

interface SubscriptionBillingModalProps {
  isOpen: boolean;
  onClose: () => void;
  language?: AppLanguage;
}

export const SubscriptionBillingModal: React.FC<SubscriptionBillingModalProps> = ({
  isOpen,
  onClose,
  language = 'en',
}) => {
  const [selectedPlan, setSelectedPlan] = useState<'starter' | 'pro' | 'enterprise'>('pro');
  const [paymentStep, setPaymentStep] = useState<'plans' | 'upi_qr' | 'success'>('plans');
  const [isProcessing, setIsProcessing] = useState(false);

  const t = TRANSLATIONS[language];

  if (!isOpen) return null;

  const plans = [
    {
      id: 'starter',
      name: 'Starter Shop',
      price: '₹499',
      period: '/ month',
      description: 'Perfect for single small retail stores & grocery counters.',
      cams: '2 Cameras Supported',
      features: [
        'Night Curfew Protection (12am - 5am)',
        'Free Web Push Phone Notifications',
        'Lightweight Python Sub-stream Edge Agent',
        'Audio Sirens & Warning Chimes',
        '7-Day Incident Snapshot Storage'
      ],
      badge: 'Basic Security',
      popular: false,
    },
    {
      id: 'pro',
      name: 'Pro Retailer',
      price: '₹899',
      period: '/ month',
      description: 'Full AI security for supermarkets, electronics shops & jewellery stores.',
      cams: 'Up to 8 Cameras Supported',
      features: [
        '24/7 Continuous AI Vision (Gemini 3.1 Flash Lite)',
        'Instant WhatsApp Photo Incident Dispatch',
        'Night Guard Patrol & Sleep Verification',
        'Camera Tampering & Lens Spray Detection',
        'Restricted Safe Box Tripwire Zones',
        '30-Day Incident Snapshot Storage'
      ],
      badge: 'Most Popular (95% of Shops)',
      popular: true,
    },
    {
      id: 'enterprise',
      name: 'Multi-Branch Enterprise',
      price: '₹1,499',
      period: '/ month',
      description: 'Central Monitoring Operations Center for chain stores & warehouses.',
      cams: 'Unlimited Cameras & Fleet',
      features: [
        'Central Monitoring SOC Multi-Site Dashboard',
        '1-Click Police & Insurance FIR Dockets',
        'DVR Storage & Hard Drive Telemetry',
        'Multi-Tenant Role Permissions & Viewer Access',
        'Unlimited WhatsApp Dispatches & VIP Support',
        'Custom Legal Chain-of-Custody Hashing'
      ],
      badge: 'Full Commercial',
      popular: false,
    },
  ];

  const handleSimulatePayment = () => {
    setIsProcessing(true);
    setTimeout(() => {
      setIsProcessing(false);
      setPaymentStep('success');
      speakNotification(
        language === 'hi' 
          ? 'बधाई हो! आपकी दुकान का एक्यूविज़न AI सुरक्षा लाइसेंस सफलतापूर्वक सक्रिय हो गया है।' 
          : 'Congratulations! Your AcuVision AI security subscription has been successfully activated.',
        language
      );
    }, 1500);
  };

  const downloadGstInvoice = () => {
    const invoiceContent = `==========================================================
ACUVISION AI TECHNOLOGIES PVT LTD
TAX INVOICE / RECEIPT (GST COMPLIANT)
==========================================================
Invoice No:    ACU-2026-INV-8492
Date:           ${new Date().toLocaleDateString()}
GSTIN:          27AAACA0000A1Z5

Customer Details:
Store Name:     Sharma Electronics & Goods
Owner:          Ramesh Sharma (+91 98201 44821)
Address:        LBS Marg, Ghatkopar West, Mumbai, MH - 400086

----------------------------------------------------------
Plan:           ${selectedPlan === 'starter' ? 'Starter Shop (₹499)' : selectedPlan === 'pro' ? 'Pro Retailer (₹899)' : 'Multi-Branch Enterprise (₹1,499)'}
Billing Period: 1 Month (Auto-Renewing)
Active Cams:    4 Channels (Hikvision & CP Plus DVRs)
Edge Hardware:  Customer Laptop (₹0 Hardware Fee)

Subtotal:       ₹${selectedPlan === 'starter' ? '422.88' : selectedPlan === 'pro' ? '761.86' : '1,270.34'}
CGST (9%):      ₹${selectedPlan === 'starter' ? '38.06' : selectedPlan === 'pro' ? '68.57' : '114.33'}
SGST (9%):      ₹${selectedPlan === 'starter' ? '38.06' : selectedPlan === 'pro' ? '68.57' : '114.33'}
----------------------------------------------------------
Total Paid:     ${selectedPlan === 'starter' ? '₹499.00' : selectedPlan === 'pro' ? '₹899.00' : '₹1,499.00'}
Payment Mode:   UPI Instant (PhonePe / GPay / Paytm)
Status:         PAID & LICENSE ARMED
==========================================================
Thank you for securing your business with AcuVision AI.
Support: support@acuvision.ai · +91 98201 44821
`;
    const blob = new Blob([invoiceContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AcuVision_Invoice_Sharma_Electronics_${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-3 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-800 bg-slate-950/80 gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/30 border border-indigo-500/40 flex items-center justify-center text-indigo-400 shrink-0">
              <Zap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-100 text-sm sm:text-base flex items-center gap-2 truncate">
                <span>Store Subscription & Billing</span>
                <span className="hidden sm:inline text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800 shrink-0">
                  GST INVOICE
                </span>
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-400 line-clamp-1">
                Transparent monthly plans for Indian SMB shopkeepers with instant UPI activation.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="flex items-center justify-center min-w-[38px] min-h-[38px] text-slate-300 hover:text-white rounded-xl bg-slate-800 border border-slate-700/60 transition-colors shrink-0"
            title="Close"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 sm:space-y-6">
          
          {paymentStep === 'plans' && (
            <div className="space-y-6">
              
              {/* Plan Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {plans.map((plan) => {
                  const isSelected = selectedPlan === plan.id;

                  return (
                    <div
                      key={plan.id}
                      onClick={() => setSelectedPlan(plan.id as any)}
                      className={`relative p-5 rounded-2xl border text-xs cursor-pointer flex flex-col justify-between transition-all ${
                        isSelected
                          ? 'bg-indigo-950/40 border-indigo-500 shadow-xl shadow-indigo-950/50 ring-2 ring-indigo-500'
                          : 'bg-slate-950/70 hover:bg-slate-850 border-slate-800'
                      }`}
                    >
                      {plan.popular && (
                        <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-indigo-600 text-white font-mono text-[10px] font-bold shadow-md">
                          {plan.badge}
                        </div>
                      )}

                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-100 text-base">{plan.name}</span>
                          <span className="text-[11px] font-mono text-indigo-300 bg-indigo-950/60 px-2 py-0.5 rounded border border-indigo-800/80">
                            {plan.cams}
                          </span>
                        </div>

                        <div className="flex items-baseline gap-1">
                          <span className="text-3xl font-black font-mono text-white">{plan.price}</span>
                          <span className="text-slate-400 font-medium">{plan.period}</span>
                        </div>

                        <p className="text-slate-400 text-[11px]">{plan.description}</p>

                        <div className="space-y-2 pt-3 border-t border-slate-800/80">
                          {plan.features.map((feat, idx) => (
                            <div key={idx} className="flex items-start gap-2 text-slate-300">
                              <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                              <span className="text-[11px] leading-snug">{feat}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedPlan(plan.id as any);
                          setPaymentStep('upi_qr');
                        }}
                        className={`mt-5 w-full py-2.5 rounded-xl font-bold text-xs transition-all shadow-md ${
                          isSelected
                            ? 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-600/30'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                        }`}
                      >
                        Choose {plan.name}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Economic Cost Comparison Notice */}
              <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl text-xs flex items-center justify-between gap-4">
                <div>
                  <h4 className="font-bold text-slate-200">Shopkeeper ROI Guarantee:</h4>
                  <p className="text-slate-400 text-[11px] mt-0.5">
                    Hiring 1 human security guard in Mumbai / Pune costs ₹18,000 to ₹22,000 / month. AcuVision AI provides unblinking 24/7 vigil for only ₹899 / month — saving shop owners 95% on store protection!
                  </p>
                </div>
                <button
                  onClick={() => setPaymentStep('upi_qr')}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl whitespace-nowrap shadow-md transition-colors"
                >
                  Pay via UPI QR (₹{selectedPlan === 'starter' ? '499' : selectedPlan === 'pro' ? '899' : '1,499'})
                </button>
              </div>

            </div>
          )}

          {paymentStep === 'upi_qr' && (
            <div className="max-w-md mx-auto space-y-6 text-center animate-in fade-in">
              <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl space-y-4">
                <div className="flex items-center justify-center gap-2 text-indigo-400 font-bold text-sm">
                  <QrCode className="w-5 h-5" />
                  <span>Scan & Pay with Any UPI App</span>
                </div>

                {/* Simulated QR Code Canvas */}
                <div className="w-48 h-48 mx-auto bg-white p-3 rounded-2xl shadow-xl flex flex-col items-center justify-center">
                  <div className="w-full h-full bg-slate-900 rounded-xl flex flex-col items-center justify-center p-2 text-center text-white">
                    <QrCode className="w-24 h-24 text-white" />
                    <span className="text-[10px] font-mono mt-1 text-slate-300">UPI ID: acuvision@icici</span>
                  </div>
                </div>

                <div className="text-xs space-y-1">
                  <div className="font-bold text-slate-200 text-base">
                    Amount: ₹{selectedPlan === 'starter' ? '499' : selectedPlan === 'pro' ? '899' : '1,499'}
                  </div>
                  <p className="text-slate-400 text-[11px]">
                    Supported apps: Google Pay · PhonePe · Paytm · BHIM · Cred UPI
                  </p>
                </div>

                <button
                  onClick={handleSimulatePayment}
                  disabled={isProcessing}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white font-bold text-xs rounded-xl shadow-lg shadow-emerald-600/30 transition-all flex items-center justify-center gap-2"
                >
                  {isProcessing ? (
                    <span>Verifying Bank Transaction...</span>
                  ) : (
                    <span>Simulate Instant UPI Success</span>
                  )}
                </button>
              </div>

              <button
                onClick={() => setPaymentStep('plans')}
                className="text-xs text-slate-400 hover:text-slate-200 underline"
              >
                Change Plan
              </button>
            </div>
          )}

          {paymentStep === 'success' && (
            <div className="max-w-md mx-auto text-center space-y-5 animate-in zoom-in-95">
              <div className="w-16 h-16 rounded-full bg-emerald-600/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto shadow-xl">
                <CheckCircle2 className="w-10 h-10" />
              </div>

              <div>
                <h3 className="text-lg font-bold text-slate-100">
                  Subscription Successfully Activated!
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Your store license has been armed. All 4 cameras are receiving 24/7 AI threat protection.
                </p>
              </div>

              <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl text-left text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-400">License Key:</span>
                  <span className="font-mono text-indigo-300 font-bold">ACU-SUB-2026-X984</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Active Plan:</span>
                  <span className="font-bold text-slate-200 capitalize">{selectedPlan} Plan</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Valid Until:</span>
                  <span className="font-mono text-emerald-400">
                    {new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toLocaleDateString()}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-center gap-3">
                <button
                  onClick={downloadGstInvoice}
                  className="flex items-center gap-1.5 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs rounded-xl border border-slate-700 transition-colors shadow"
                >
                  <Download className="w-4 h-4 text-indigo-400" />
                  <span>Download GST Invoice</span>
                </button>

                <button
                  onClick={onClose}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow-md transition-colors"
                >
                  Return to Dashboard
                </button>
              </div>
            </div>
          )}

        </div>

      </div>
    </div>
  );
};
