// The folder picker and handle permissions are Chromium-only, so TypeScript's
// DOM library doesn't include them yet.
interface FileSystemHandlePermissionDescriptor {
  mode?: "read" | "readwrite";
}

interface FileSystemHandle {
  queryPermission(descriptor?: FileSystemHandlePermissionDescriptor): Promise<PermissionState>;
  requestPermission(descriptor?: FileSystemHandlePermissionDescriptor): Promise<PermissionState>;
}

interface Window {
  showDirectoryPicker?(options?: {id?: string; mode?: "read" | "readwrite"}): Promise<FileSystemDirectoryHandle>;
}
