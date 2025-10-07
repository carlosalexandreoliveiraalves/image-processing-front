import { Routes } from '@angular/router';
import { HomeComponent } from './pages/home/home.component';
import { VideoComponent } from './components/video/video.component';
import { DashboardComponent } from './pages/dashboard/dashboard.component';

export const routes: Routes = [

    // { path: '', component: HomeComponent, children: [
    //     { path: 'processar-imagem', component: VideoComponent },
    //     {path: 'dashboard', component: DashboardComponent}

    // ]}

    {
        path: '', component: DashboardComponent
    }
];
