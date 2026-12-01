import * as ImagePicker from 'expo-image-picker';

import { deleteProfilePhoto, pickProfilePhoto, profilePhotoUri } from '../profile-photo';

// A pretend disk: the URIs of the files and folders that exist.
const mockDisk = new Set<string>();

type MockPathPart = string | { uri: string };

// The camera and photo library only exist on a device, so each test decides what the rider does.
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

jest.mock('expo-file-system', () => {
  const join = (parts: MockPathPart[]) => parts.map((part) => (typeof part === 'string' ? part : part.uri)).join('/');

  class Directory {
    uri: string;
    constructor(...parts: MockPathPart[]) {
      this.uri = join(parts);
    }
    get exists() {
      return mockDisk.has(this.uri);
    }
    create() {
      mockDisk.add(this.uri);
    }
  }

  class File {
    uri: string;
    constructor(...parts: MockPathPart[]) {
      this.uri = join(parts);
    }
    get exists() {
      return mockDisk.has(this.uri);
    }
    async copy(destination: File) {
      if (!mockDisk.has(this.uri)) throw new Error(`No such file: ${this.uri}`);
      mockDisk.add(destination.uri);
    }
    delete() {
      if (!mockDisk.delete(this.uri)) throw new Error(`No such file: ${this.uri}`);
    }
  }

  return { File, Directory, Paths: { document: new Directory('file:///documents') } };
});

const picker = jest.mocked(ImagePicker);
const PICKED = 'file:///cache/ImagePicker/picked.jpg';

function riderPicks(uri: string) {
  const result = { canceled: false, assets: [{ uri }] } as ImagePicker.ImagePickerResult;
  picker.launchImageLibraryAsync.mockResolvedValue(result);
  picker.launchCameraAsync.mockResolvedValue(result);
}

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  mockDisk.clear();
  mockDisk.add(PICKED);
  picker.requestCameraPermissionsAsync.mockResolvedValue({ granted: true } as ImagePicker.CameraPermissionResponse);
});

describe('pickProfilePhoto', () => {
  it('copies a photo chosen from the library into the documents folder and returns its file name', async () => {
    riderPicks(PICKED);

    const fileName = await pickProfilePhoto('library');

    expect(fileName).toMatch(/^profile-\d+\.jpg$/);
    expect(profilePhotoUri(fileName!)).toBe(`file:///documents/profile-photos/${fileName}`);
    expect(mockDisk.has(profilePhotoUri(fileName!))).toBe(true);
  });

  it('opens the library without asking for the camera permission', async () => {
    riderPicks(PICKED);

    await pickProfilePhoto('library');

    expect(picker.requestCameraPermissionsAsync).not.toHaveBeenCalled();
    expect(picker.launchCameraAsync).not.toHaveBeenCalled();
  });

  it('saves a photo taken with the camera', async () => {
    riderPicks(PICKED);

    const fileName = await pickProfilePhoto('camera');

    expect(picker.launchCameraAsync).toHaveBeenCalled();
    expect(mockDisk.has(profilePhotoUri(fileName!))).toBe(true);
  });

  it('returns nothing and saves nothing when the rider closes the picker', async () => {
    picker.launchImageLibraryAsync.mockResolvedValue({ canceled: true, assets: null });

    expect(await pickProfilePhoto('library')).toBeNull();
    expect([...mockDisk]).toEqual([PICKED]);
  });

  it('explains how to continue when the camera permission is refused, and does not open the camera', async () => {
    picker.requestCameraPermissionsAsync.mockResolvedValue({ granted: false } as ImagePicker.CameraPermissionResponse);

    await expect(pickProfilePhoto('camera')).rejects.toMatchObject({
      code: 'photo/denied',
      message: expect.stringMatching(/camera/i),
    });
    expect(picker.launchCameraAsync).not.toHaveBeenCalled();
  });

  it('says the camera is not available on a device without one, such as a simulator', async () => {
    picker.launchCameraAsync.mockRejectedValue(new Error('Camera not available on simulator'));

    await expect(pickProfilePhoto('camera')).rejects.toMatchObject({
      code: 'photo/unavailable',
      message: expect.stringMatching(/library/i),
    });
  });

  it('reports that the photo could not be saved when copying it fails', async () => {
    riderPicks('file:///cache/ImagePicker/already-deleted.jpg');

    await expect(pickProfilePhoto('library')).rejects.toMatchObject({ code: 'photo/save-failed' });
  });
});

describe('deleteProfilePhoto', () => {
  it('removes a saved photo from the documents folder', async () => {
    riderPicks(PICKED);
    const fileName = (await pickProfilePhoto('library'))!;

    deleteProfilePhoto(fileName);

    expect(mockDisk.has(profilePhotoUri(fileName))).toBe(false);
  });

  it('does nothing when the photo is already gone', () => {
    expect(() => deleteProfilePhoto('profile-1.jpg')).not.toThrow();
  });
});
