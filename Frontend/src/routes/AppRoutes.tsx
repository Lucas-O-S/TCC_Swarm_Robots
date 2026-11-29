import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppLayout } from '../components/Layout/AppLayout';
import { RequireAuth } from './RequireAuth';
import { ScenarioBuilder } from '../screens/ScenarioBuilder/ScenarioBuilder';

// Cada tela vira um chunk JS separado, baixado só quando a rota é
// visitada — evita carregar tudo junto no bundle principal que carrega no
// /login.
const LoginScreen = lazy(() =>
  import('../screens/auth/LoginScreen').then((m) => ({ default: m.LoginScreen })),
);
const Visualizer = lazy(() =>
  import('../screens/Visualizer/Visualizer').then((m) => ({ default: m.Visualizer })),
);
const TaskBuilder = lazy(() =>
  import('../screens/TaskBuilder/TaskBuilder').then((m) => ({ default: m.TaskBuilder })),
);

// Mapa de rotas do app. /login fica fora da casca de navegação; todas as
// telas autenticadas são filhas de <RequireAuth /> (sem token → /login) e de
// <AppLayout /> (barra MARI + menu + Sair).
//
// /robos removida a pedido (2026-09-01): só a estrutura de integração com o
// backend (src/dto, src/model, src/mapper, src/services/RobotService)
// deveria existir nesta rodada, sem tela ainda. /tarefas voltou como
// TaskBuilder (mesmo padrão do ScenarioBuilder, ver src/screens/TaskBuilder).
//
// /dashboard e /mapa-teste sem acesso a pedido (2026-10-05): as telas
// continuam em src/screens (dashboard, map-test), só sem rota e sem menu.
//
// /simulacao sem acesso a pedido (2026-11-28): com o mapa vindo da borda e os
// robôs do gateway no Visualizador, a Simulação não faz mais sentido. A tela
// continua em src/screens/Simulation (e as peças dela seguem usadas pelo
// Visualizador); a rota só redireciona pro Visualizador, pra link salvo não
// cair em página em branco.
export function AppRoutes() {
  return (
    <BrowserRouter>
      <Suspense fallback={<div style={{ padding: 24 }}>Carregando...</div>}>
        <Routes>
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/login" element={<LoginScreen />} />

          <Route element={<RequireAuth />}>
            <Route element={<AppLayout />}>
              <Route path="/simulacao" element={<Navigate to="/visualizador" replace />} />
              <Route path="/visualizador" element={<Visualizer />} />
              <Route path="/ScenarioBuilder" element={<ScenarioBuilder />} />
              {/* Rota antiga (antes do rename Cenario -> Scenario): mantém links salvos funcionando. */}
              <Route path="/CenarioBuilder" element={<Navigate to="/ScenarioBuilder" replace />} />
              <Route path="/TaskBuilder" element={<TaskBuilder />} />
            </Route>
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}