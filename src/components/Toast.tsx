import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle, Info, AlertTriangle } from 'lucide-react';
import { useApp } from '../store/AppContext';

const icons = {
  success: <CheckCircle size={15} />,
  info: <Info size={15} />,
  warning: <AlertTriangle size={15} />,
};

export default function ToastContainer() {
  const { state } = useApp();

  return (
    <div className="toast-container">
      <AnimatePresence>
        {state.toasts.map((toast) => (
          <motion.div
            key={toast.id}
            className={`toast toast-${toast.type}`}
            initial={{ opacity: 0, x: 40, scale: 0.97 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 40, scale: 0.97 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            {icons[toast.type]}
            {toast.message}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
