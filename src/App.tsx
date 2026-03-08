import { AnimatePresence, motion } from 'framer-motion';
import { AppProvider, useApp } from './store/AppContext';
import Sidebar from './components/Sidebar';
import TopBar from './components/TopBar';
import ToastContainer from './components/Toast';
import ApiKeysModal from './components/ApiKeysModal';
import BrandSetup from './screens/BrandSetup';
import ImageStudio from './screens/ImageStudio';
import VideoStudio from './screens/VideoStudio';
import ContentCalendar from './screens/ContentCalendar';
import SavedPosts from './screens/SavedPosts';

function ScreenRouter() {
  const { state } = useApp();

  const screens = {
    'brand-setup': <BrandSetup />,
    'image-studio': <ImageStudio />,
    'video-studio': <VideoStudio />,
    'content-calendar': <ContentCalendar />,
    'saved-posts': <SavedPosts />,
  };

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={state.currentScreen}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
      >
        {screens[state.currentScreen]}
      </motion.div>
    </AnimatePresence>
  );
}

function AppLayout() {
  return (
    <div className="app-layout">
      <Sidebar />
      <div className="app-main">
        <TopBar />
        <main className="app-content">
          <ScreenRouter />
        </main>
      </div>
      <ToastContainer />
      <ApiKeysModal />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppLayout />
    </AppProvider>
  );
}
