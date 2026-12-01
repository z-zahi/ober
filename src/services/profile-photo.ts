import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

import { AppError } from '../lib/errors';

/**
 * Device feature: the rider takes a profile photo with the camera or chooses one from the photo library.
 * The picker hands back a temporary file, so the photo is copied into the app's documents folder,
 * which the system never clears. Only the file name is stored in the database, because the full
 * path of the documents folder can change when the app is updated.
 */
export type PhotoSource = 'camera' | 'library';

const FOLDER = 'profile-photos';

const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  allowsEditing: true,
  aspect: [1, 1],
  quality: 0.7,
};

/** Where a saved profile photo is on this device right now. */
export function profilePhotoUri(fileName: string): string {
  return new File(Paths.document, FOLDER, fileName).uri;
}

/** Opens the camera or the library. Returns the saved file name, or null when the rider cancels. */
export async function pickProfilePhoto(source: PhotoSource): Promise<string | null> {
  const result = source === 'camera' ? await takePhoto() : await chooseFromLibrary();
  if (result.canceled || !result.assets?.length) return null;
  return savePhoto(result.assets[0].uri);
}

async function takePhoto(): Promise<ImagePicker.ImagePickerResult> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    throw new AppError(
      'photo/denied',
      'Ober needs the camera permission to take your photo. Allow it in Settings, or choose a photo from your library.'
    );
  }
  try {
    return await ImagePicker.launchCameraAsync(PICKER_OPTIONS);
  } catch (error) {
    // Simulators and some tablets have no camera.
    throw new AppError(
      'photo/unavailable',
      'The camera is not available on this device. Choose a photo from your library instead.',
      error
    );
  }
}

async function chooseFromLibrary(): Promise<ImagePicker.ImagePickerResult> {
  try {
    return await ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS);
  } catch (error) {
    throw new AppError('photo/unavailable', 'We could not open your photo library. Please try again.', error);
  }
}

async function savePhoto(pickedUri: string): Promise<string> {
  try {
    const folder = new Directory(Paths.document, FOLDER);
    if (!folder.exists) folder.create();

    const extension = pickedUri.match(/\.(\w+)$/)?.[1]?.toLowerCase() ?? 'jpg';
    const fileName = `profile-${Date.now()}.${extension}`;
    await new File(pickedUri).copy(new File(folder, fileName));
    return fileName;
  } catch (error) {
    throw new AppError('photo/save-failed', 'We could not save your photo. Please try again.', error);
  }
}

/** Removes a photo that is no longer used. A file that is already gone is not an error. */
export function deleteProfilePhoto(fileName: string): void {
  try {
    const file = new File(Paths.document, FOLDER, fileName);
    if (file.exists) file.delete();
  } catch (error) {
    console.warn('[ober] could not delete an old profile photo', error);
  }
}
