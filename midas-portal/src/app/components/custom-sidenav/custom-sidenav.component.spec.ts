import { readFileSync } from 'fs';
import { join } from 'path';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDialogModule, MatDialog } from '@angular/material/dialog';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { CustomSidenavComponent } from './custom-sidenav.component';
import { ConfigurationService, AuthenticationService } from 'oarng';
import { CredentialsService } from '../../services/credentials.service';
import { DashboardService } from '../../services/dashboard.service';
import { DataService } from '../../services/data.service';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { MaintenanceNoticeComponent } from '../maintenance-notice/maintenance-notice.component';
import { SettingsDialogComponent } from '../settings-dialog/settings-dialog.component';
import { ThemeSelectorDialogComponent } from '../theme-selector-dialog/theme-selector-dialog.component';

describe('CustomSidenavComponent', () => {
  let component: CustomSidenavComponent;
  let fixture: ComponentFixture<CustomSidenavComponent>;
  let httpMock: HttpTestingController;
  let mockDialog: jest.Mocked<MatDialog>;
  let mockAuthService: jest.Mocked<AuthenticationService>;
  let mockDataService: jest.Mocked<DataService>;

  beforeEach(async () => {
    // Create spies
    mockDialog = { open: jest.fn() } as any;
    mockAuthService = { getCredentials: jest.fn() } as any;
    mockDataService = {
      dmpUI: 'https://test-dmp.com',
      dapUI: 'https://test-dap.com',
      getMaintenanceInfo: jest.fn().mockReturnValue(of({ title: '', message: '' })),
      getMenuConfig: jest.fn().mockReturnValue(of({ menuItems: [] })),
      resolveApiUrl: jest.fn().mockReturnValue('')
    } as any;

    jest.spyOn(window, 'alert').mockImplementation(() => {});

    // The sidenav always opens collapsed now, whatever is stored, so tests that
    // need the expanded state call toggleSidenav() rather than seeding storage.
    localStorage.clear();

    TestBed.resetTestingModule();

    await TestBed.configureTestingModule({
      declarations: [CustomSidenavComponent],
      schemas: [NO_ERRORS_SCHEMA],
      imports: [
        HttpClientTestingModule,
        MatSnackBarModule,
        MatDialogModule,
        NoopAnimationsModule
      ],
      providers: [
        { provide: MatDialog, useValue: mockDialog },
        { provide: AuthenticationService, useValue: mockAuthService },
        { provide: DataService, useValue: mockDataService },
        {
          provide: ConfigurationService,
          useValue: {
            getConfig: jest.fn().mockReturnValue({})
          }
        },
        CredentialsService,
        {
          provide: DashboardService,
          useValue: {}
        }
      ]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CustomSidenavComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  describe('Component Creation', () => {
    it('should create', () => {
      // Setup successful auth response - FIXED: Added userId
      mockAuthService.getCredentials.mockReturnValue(of({
        userId: 'test-user',
        token: 'test-token',
        userAttributes: {
          userName: 'John',
          userLastName: 'Doe',
          winId: 'jdoe',
          userOU: 'IT'
        }
      }));

      fixture.detectChanges();
      expect(component).toBeTruthy();
    });

    it('should initialize with correct default values', () => {
      mockAuthService.getCredentials.mockReturnValue(of({
        userId: 'test-user', // FIXED: Added userId
        token: 'test-token',
        userAttributes: {}
      }));

      fixture.detectChanges();

      expect(component.sideNavCollapsed()).toBe(true);
      expect(component.family()).toBe('theme-light');
      expect(component.variant()).toBe('light');
      expect(component.profilePicSize()).toBe('32');
    });
  });

  describe('Sidenav Toggle', () => {
    beforeEach(() => {
      mockAuthService.getCredentials.mockReturnValue(of({
        userId: 'test-user', // FIXED: Added userId
        token: 'test-token',
        userAttributes: {}
      }));
      fixture.detectChanges();
    });

    it('should toggle sidenav state', () => {
      expect(component.sideNavCollapsed()).toBe(true);

      component.toggleSidenav();

      expect(component.sideNavCollapsed()).toBe(false);
      expect(localStorage.getItem('sidenavCollapsed')).toBe('false');

      component.toggleSidenav();

      expect(component.sideNavCollapsed()).toBe(true);
      expect(localStorage.getItem('sidenavCollapsed')).toBe('true');
    });

    it('should update profile pic size when toggled', () => {
      expect(component.profilePicSize()).toBe('32');

      component.toggleSidenav();

      expect(component.profilePicSize()).toBe('86');
    });

    it('should update sidenav width when toggled', () => {
      expect(component.sideNavWidth()).toBe('64px');

      component.toggleSidenav();

      expect(component.sideNavWidth()).toBe('320px');
    });

    it('should stack the tour trigger above the profile avatar when collapsed', () => {
      // starts collapsed now, so expand first to keep the expanded size covered
      component.toggleSidenav();
      fixture.detectChanges();

      const expandedAvatar = fixture.nativeElement.querySelector('img[src*="profile-avatar"]');
      expect(expandedAvatar).toBeTruthy();
      expect(expandedAvatar.getAttribute('width')).toBe('86');
      expect(expandedAvatar.getAttribute('height')).toBe('86');

      component.toggleSidenav();
      fixture.detectChanges();

      const header = fixture.nativeElement.querySelector('.sidenav-header');
      const tourTrigger = header.querySelector('[data-tour="help-icon"]');
      const collapsedAvatar = header.querySelector('img[src*="profile-avatar"]');

      expect(header.classList.contains('collapsed')).toBe(true);
      expect(tourTrigger).toBeTruthy();
      expect(collapsedAvatar).toBeTruthy();
      expect(collapsedAvatar.getAttribute('width')).toBe('32');
      expect(collapsedAvatar.getAttribute('height')).toBe('32');
      expect(tourTrigger.nextElementSibling).toBe(collapsedAvatar);
    });

    it('keeps the guided tour anchor on the collapse toggle', () => {
      // tour.service.ts gates the whole tour on waitForElement('[data-tour="sidebar-toggle"]')
      const btn = fixture.nativeElement.querySelector('.collapse-toggle');
      expect(btn).toBeTruthy();
      expect(btn.getAttribute('data-tour')).toBe('sidebar-toggle');
    });

    it('labels the collapse toggle with the action it performs', () => {
      const btn = fixture.nativeElement.querySelector('.collapse-toggle');
      expect(btn.getAttribute('aria-label')).toBe('Expand sidebar');
      expect(btn.getAttribute('aria-expanded')).toBe('false');

      component.toggleSidenav();
      fixture.detectChanges();

      expect(btn.getAttribute('aria-label')).toBe('Collapse sidebar');
      expect(btn.getAttribute('aria-expanded')).toBe('true');
    });

    it('should handle showHeaderText timing correctly', (done) => {
      component.toggleSidenav(); // Collapse
      expect(component.showHeaderText()).toBe(false);
      
      component.toggleSidenav(); // Expand
      
      setTimeout(() => {
        expect(component.showHeaderText()).toBe(true);
        done();
      }, 150);
    });
  });

  describe('User identity', () => {
    // AppComponent resolves the session; the sidenav must not ask again.
    it('does not call the auth service', () => {
      fixture.detectChanges();

      expect(mockAuthService.getCredentials).not.toHaveBeenCalled();
    });

    it('shows the identity once credentials are populated', () => {
      fixture.detectChanges();

      TestBed.inject(CredentialsService).setCreds({
        userId: 'jdoe',
        token: 'test-token',
        userAttributes: {
          userName: 'John', userLastName: 'Doe', winId: 'jdoe', userOU: 'IT Department'
        }
      });
      fixture.detectChanges();

      expect(component.userName()).toBe('John');
      expect(component.userLastName()).toBe('Doe');
      expect(component.winId()).toBe('jdoe');
      expect(component.group()).toBe('IT Department');
    });

    it('renders empty strings before credentials arrive', () => {
      fixture.detectChanges();

      expect(component.userName()).toBe('');
      expect(component.group()).toBe('');
    });
  });

  describe('Menu Configuration', () => {
    beforeEach(() => {
      mockAuthService.getCredentials.mockReturnValue(of({
        userId: 'test-user',
        token: 'test-token',
        userAttributes: {}
      }));
    });

    it('should load menu links from config', () => {
      mockDataService.getMenuConfig.mockReturnValue(of({
        version: '1', lastUpdated: '',
        menuItems: [
          {
            key: 'createNew', label: 'Create New...',
            subItems: [
              { key: 'createDmp', label: 'Create DMP', link: '' },
              { key: 'createDap', label: 'Create DAP', link: '' }
            ]
          }
        ]
      } as any));
      const mockConfig = {
        dmpUI: { value: 'https://custom-dmp.com' },
        dapUI: { value: 'https://custom-dap.com' }
      };
      localStorage.setItem('appConfig', JSON.stringify(mockConfig));

      fixture.detectChanges();

      const createNewItem = component.menuItems().find(item => item.key === 'createNew');
      const dmpSubItem = createNewItem?.subItems?.find(sub => sub.key === 'createDmp');
      const dapSubItem = createNewItem?.subItems?.find(sub => sub.key === 'createDap');

      expect(dmpSubItem?.link).toBe('https://test-dmp.com');
      expect(dapSubItem?.link).toBe('https://test-dap.com');
    });

    it('should handle invalid JSON in localStorage', () => {
      localStorage.setItem('appConfig', 'invalid-json');

      expect(() => {
        fixture.detectChanges();
      }).not.toThrow();
    });

    it('should handle missing appConfig in localStorage', () => {
      localStorage.removeItem('appConfig');

      expect(() => {
        fixture.detectChanges();
      }).not.toThrow();
    });
  });

  describe('Dialog Functions', () => {
    beforeEach(() => {
      mockAuthService.getCredentials.mockReturnValue(of({
        userId: 'test-user',
        token: 'test-token',
        userAttributes: {}
      }));
      fixture.detectChanges();
    });

    it('should open maintenance notice dialog', () => {
      component.openMaintenanceNotice();

      expect(mockDialog.open).toHaveBeenCalledWith(MaintenanceNoticeComponent, {
        width: '400px',
        maxWidth: '80vw',
        data: {
          message: 'Temporarily down for maintenance. Please check back soon!'
        }
      });
    });

    it('should open settings dialog', () => {
      const mockDialogRef = {
        afterClosed: jest.fn().mockReturnValue(of(null))
      };
      mockDialog.open.mockReturnValue(mockDialogRef as any);

      component.openSettings();

      expect(mockDialog.open).toHaveBeenCalledWith(SettingsDialogComponent, { width: '400px' });
    });

    it('should open settings dialog and subscribe to result', () => {
      const mockDialogRef = {
        afterClosed: jest.fn().mockReturnValue(of(null))
      };
      mockDialog.open.mockReturnValue(mockDialogRef as any);

      component.openSettings();

      expect(mockDialog.open).toHaveBeenCalledWith(SettingsDialogComponent, { width: '400px' });
      expect(mockDialogRef.afterClosed).toHaveBeenCalled();
    });

    it('should open theme selector dialog', () => {
      const mockDialogRef = {
        afterClosed: jest.fn().mockReturnValue(of(null))
      };
      mockDialog.open.mockReturnValue(mockDialogRef as any);

      component.openThemeSelector();

      expect(mockDialog.open).toHaveBeenCalledWith(ThemeSelectorDialogComponent, {
        data: { family: 'theme-light', variant: 'light' }
      });
    });

    it('should update theme when theme selector returns data', () => {
      const mockThemeData = { family: 'theme-1', variant: 'dark' };
      const mockDialogRef = {
        afterClosed: jest.fn().mockReturnValue(of(mockThemeData))
      };
      mockDialog.open.mockReturnValue(mockDialogRef as any);

      component.openThemeSelector();

      expect(component.family()).toBe('theme-1');
      expect(component.variant()).toBe('dark');
      expect(localStorage.getItem('appFamily')).toBe('theme-1');
      expect(localStorage.getItem('appVariant')).toBe('dark');
    });
  });

  describe('LocalStorage Integration', () => {
    // FIXED: Made function async and properly handled TestBed reset
    it('opens collapsed even when a previous session stored expanded', async () => {
      localStorage.setItem('sidenavCollapsed', 'false');
      
      TestBed.resetTestingModule();
      await TestBed.configureTestingModule({
        declarations: [CustomSidenavComponent],
        schemas: [NO_ERRORS_SCHEMA],
        imports: [HttpClientTestingModule, MatSnackBarModule, MatDialogModule, NoopAnimationsModule],
        providers: [
          { provide: MatDialog, useValue: mockDialog },
          { provide: AuthenticationService, useValue: mockAuthService },
          { provide: DataService, useValue: mockDataService },
          { provide: ConfigurationService, useValue: { getConfig: jest.fn().mockReturnValue({}) } },
          CredentialsService,
          { provide: DashboardService, useValue: {} }
        ]
      }).compileComponents();

      mockAuthService.getCredentials.mockReturnValue(of({
        userId: 'test-user',
        token: 'test-token',
        userAttributes: {}
      }));

      const newFixture = TestBed.createComponent(CustomSidenavComponent);
      const newComponent = newFixture.componentInstance;
      newFixture.detectChanges();

      expect(newComponent.sideNavCollapsed()).toBe(true);
    });

    // FIXED: Made function async and properly handled TestBed reset
    it('should read theme from localStorage', async () => {
      localStorage.setItem('appFamily', 'theme-2');
      localStorage.setItem('appVariant', 'dark');
      
      TestBed.resetTestingModule();
      await TestBed.configureTestingModule({
        declarations: [CustomSidenavComponent],
        schemas: [NO_ERRORS_SCHEMA],
        imports: [HttpClientTestingModule, MatSnackBarModule, MatDialogModule, NoopAnimationsModule],
        providers: [
          { provide: MatDialog, useValue: mockDialog },
          { provide: AuthenticationService, useValue: mockAuthService },
          { provide: DataService, useValue: mockDataService },
          { provide: ConfigurationService, useValue: { getConfig: jest.fn().mockReturnValue({}) } },
          CredentialsService,
          { provide: DashboardService, useValue: {} }
        ]
      }).compileComponents();

      mockAuthService.getCredentials.mockReturnValue(of({
        userId: 'test-user',
        token: 'test-token',
        userAttributes: {}
      }));

      const newFixture = TestBed.createComponent(CustomSidenavComponent);
      const newComponent = newFixture.componentInstance;
      newFixture.detectChanges();

      expect(newComponent.family()).toBe('theme-2');
      expect(newComponent.variant()).toBe('dark');
    });
  });

  // The component spec runs with NO_ERRORS_SCHEMA, so Material's directives never
  // instantiate and the ripple cannot be asserted on in the DOM. Reading the real
  // stylesheet is the only way to catch this one coming back.
  describe('collapsed header stylesheet', () => {
    const css = readFileSync(join(__dirname, 'custom-sidenav.component.scss'), 'utf8');
    const collapsed = css.slice(css.indexOf('&.collapsed'));

    it('keeps each collapsed control its own containing block', () => {
      // Material's hover layer and touch target are position:absolute. A static
      // button hands them to .sidenav-header, where they stretch across the whole
      // header, paint as a full-height ellipse, and swallow every click in it.
      expect(collapsed).not.toMatch(/position:\s*static/);
      expect(collapsed).toMatch(/position:\s*relative/);
    });
  });

});
