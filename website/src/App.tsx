import { BrowserRouter, Route, Routes } from "react-router-dom";
import Layout from "@/components/Layout";
import Home from "@/pages/Home";
import Books from "@/pages/Books";
import Tutorials from "@/pages/Tutorials";
import Training from "@/pages/Training";
import LiveDemo from "@/pages/LiveDemo";
import Game from "@/pages/Game";
import Library from "@/pages/Library";
import Tracker from "@/pages/Tracker";

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="books" element={<Books />} />
          <Route path="tutorials" element={<Tutorials />} />
          <Route path="training" element={<Training />} />
          <Route path="live-demo" element={<LiveDemo />} />
          <Route path="game" element={<Game />} />
          <Route path="library" element={<Library />} />
          <Route path="tracker" element={<Tracker />} />
          <Route path="*" element={<Home />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
