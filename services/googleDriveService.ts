
// Configuración de Google Drive API
// NOTA: En un entorno de producción, estas claves deben protegerse o configurarse en variables de entorno.
// Para que esto funcione, debes crear un proyecto en Google Cloud Console, habilitar Drive API
// y crear credenciales OAuth 2.0 (Client ID) y API Key.

// REEMPLAZA ESTOS VALORES CON LOS TUYOS DE GOOGLE CLOUD CONSOLE
const CLIENT_ID = 'TU_CLIENT_ID_AQUI.apps.googleusercontent.com'; 
const API_KEY = 'TU_API_KEY_AQUI'; 

const DISCOVERY_DOC = 'https://www.googleapis.com/discovery/v1/apis/drive/v3/rest';
const SCOPES = 'https://www.googleapis.com/auth/drive.file'; // Solo acceso a archivos creados por la app

export interface DriveFile {
  id: string;
  name: string;
}

let tokenClient: any;
let gapiInited = false;
let gisInited = false;

export const googleDriveService = {
  isConfigured: () => {
    return CLIENT_ID !== 'TU_CLIENT_ID_AQUI.apps.googleusercontent.com' && API_KEY !== 'TU_API_KEY_AQUI';
  },

  init: async () => {
    return new Promise<void>((resolve, reject) => {
      const gapi = (window as any).gapi;
      const google = (window as any).google;

      if (!gapi || !google) {
        reject("Google Scripts not loaded");
        return;
      }

      gapi.load('client', async () => {
        try {
          await gapi.client.init({
            apiKey: API_KEY,
            discoveryDocs: [DISCOVERY_DOC],
          });
          gapiInited = true;
          
          tokenClient = google.accounts.oauth2.initTokenClient({
            client_id: CLIENT_ID,
            scope: SCOPES,
            callback: '', // defined later
          });
          gisInited = true;
          resolve();
        } catch (err) {
          reject(err);
        }
      });
    });
  },

  signIn: async (): Promise<string> => {
    return new Promise((resolve, reject) => {
      tokenClient.callback = async (resp: any) => {
        if (resp.error !== undefined) {
          reject(resp);
        }
        resolve(resp.access_token);
      };
      // Prompt the user to select a Google Account and ask for consent to share their data
      if ((window as any).gapi.client.getToken() === null) {
        tokenClient.requestAccessToken({prompt: 'consent'});
      } else {
        tokenClient.requestAccessToken({prompt: ''});
      }
    });
  },

  findOrCreateFolder: async (folderName: string): Promise<string> => {
    const gapi = (window as any).gapi;
    // 1. Buscar si existe la carpeta
    const query = `mimeType='application/vnd.google-apps.folder' and name='${folderName}' and trashed=false`;
    const response = await gapi.client.drive.files.list({
      q: query,
      fields: 'files(id, name)',
      spaces: 'drive',
    });

    const files = response.result.files;
    if (files && files.length > 0) {
      return files[0].id;
    }

    // 2. Si no existe, crearla
    const fileMetadata = {
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
    };
    const createResponse = await gapi.client.drive.files.create({
      resource: fileMetadata,
      fields: 'id',
    });
    return createResponse.result.id;
  },

  saveData: async (fileName: string, data: any) => {
    const gapi = (window as any).gapi;
    const folderId = await googleDriveService.findOrCreateFolder('TAEGEN_SYSTEM');
    
    // Buscar si el archivo ya existe en esa carpeta
    const query = `name='${fileName}' and '${folderId}' in parents and trashed=false`;
    const listResponse = await gapi.client.drive.files.list({
        q: query,
        fields: 'files(id, name)',
    });
    
    const existingFile = listResponse.result.files?.[0];
    const fileContent = JSON.stringify(data, null, 2);

    const fileMetadata = {
        name: fileName,
        parents: existingFile ? [] : [folderId], // Solo asignar padre si es nuevo
    };

    const boundary = '-------314159265358979323846';
    const delimiter = "\r\n--" + boundary + "\r\n";
    const close_delim = "\r\n--" + boundary + "--";

    const contentType = 'application/json';

    const multipartRequestBody =
        delimiter +
        'Content-Type: application/json\r\n\r\n' +
        JSON.stringify(fileMetadata) +
        delimiter +
        'Content-Type: ' + contentType + '\r\n\r\n' +
        fileContent +
        close_delim;

    const request = gapi.client.request({
        'path': existingFile ? `/upload/drive/v3/files/${existingFile.id}` : '/upload/drive/v3/files',
        'method': existingFile ? 'PATCH' : 'POST',
        'params': {'uploadType': 'multipart'},
        'headers': {
          'Content-Type': 'multipart/related; boundary="' + boundary + '"'
        },
        'body': multipartRequestBody
    });

    return request;
  },

  loadData: async (fileName: string): Promise<any> => {
    const gapi = (window as any).gapi;
    const folderId = await googleDriveService.findOrCreateFolder('TAEGEN_SYSTEM');

    const query = `name='${fileName}' and '${folderId}' in parents and trashed=false`;
    const listResponse = await gapi.client.drive.files.list({
        q: query,
        fields: 'files(id, name)',
    });

    const file = listResponse.result.files?.[0];
    if (!file) throw new Error("Archivo no encontrado en Drive.");

    const response = await gapi.client.drive.files.get({
        fileId: file.id,
        alt: 'media'
    });

    return response.result;
  }
};
