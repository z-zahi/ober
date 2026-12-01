import * as Location from 'expo-location';

import { getCurrentCoordinates } from '../location';

// The GPS only exists on a device, so each test decides what the device answers.
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  hasServicesEnabledAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

const device = jest.mocked(Location);

function deviceAllowsLocation() {
  device.hasServicesEnabledAsync.mockResolvedValue(true);
  device.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true } as Location.LocationPermissionResponse);
}

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('getCurrentCoordinates', () => {
  it('returns where the phone is once the rider allows location', async () => {
    deviceAllowsLocation();
    device.getCurrentPositionAsync.mockResolvedValue({
      coords: { latitude: 30.1178, longitude: 31.6062 },
    } as Location.LocationObject);

    expect(await getCurrentCoordinates()).toEqual({ latitude: 30.1178, longitude: 31.6062 });
  });

  it('explains how to continue when the rider refuses the permission, and reads nothing', async () => {
    device.hasServicesEnabledAsync.mockResolvedValue(true);
    device.requestForegroundPermissionsAsync.mockResolvedValue({ granted: false } as Location.LocationPermissionResponse);

    await expect(getCurrentCoordinates()).rejects.toMatchObject({
      code: 'location/denied',
      message: expect.stringMatching(/permission/i),
    });
    expect(device.getCurrentPositionAsync).not.toHaveBeenCalled();
  });

  it('says location is switched off without asking for the permission', async () => {
    device.hasServicesEnabledAsync.mockResolvedValue(false);

    await expect(getCurrentCoordinates()).rejects.toMatchObject({ code: 'location/disabled' });
    expect(device.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('reports that the position could not be found when the GPS fails', async () => {
    deviceAllowsLocation();
    device.getCurrentPositionAsync.mockRejectedValue(new Error('kCLErrorDomain error 0'));

    await expect(getCurrentCoordinates()).rejects.toMatchObject({
      code: 'location/unavailable',
      message: expect.not.stringMatching(/kCLErrorDomain/),
    });
  });
});
