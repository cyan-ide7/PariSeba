import { Address, AddressLabel, AddressLabelSchema, GeoPlace } from '@pariseva/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  AuthedRunner,
  buildAddressPayload,
  buildAddressSearchQuery,
  doesPlaceMatchTypedAddress,
  extractErrorMessage,
  SessionExpiredError,
  ShowToastFn,
} from '../helpers';
import { CustomerTranslations } from '../i18n';
import { getCurrentDeviceCoords } from '../location';
import { COLORS, sharedStyles } from '../theme';
import { OsmMap } from './OsmMap';
import { DEFAULT_MAP_LAT, DEFAULT_MAP_LNG } from './osmMapTypes';

type AddressInputMode = 'map' | 'type';

interface VerifiedLocation {
  lat: number;
  lng: number;
  city: string;
  pincode: string;
}

interface AddressPickerSectionProps {
  t: CustomerTranslations;
  addresses: Address[];
  selectedAddressId: string | null;
  loadingAddresses: boolean;
  defaultPincode?: string;
  runAuthed: AuthedRunner;
  onSelectAddress: (addressId: string) => void;
  onAddressCreated: (address: Address) => void;
  onAddressDeleted: (addressId: string) => void;
  onShowToast?: ShowToastFn;
}

export function AddressPickerSection({
  t,
  addresses,
  selectedAddressId,
  loadingAddresses,
  defaultPincode = '',
  runAuthed,
  onSelectAddress,
  onAddressCreated,
  onAddressDeleted,
  onShowToast,
}: AddressPickerSectionProps) {
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [addressMode, setAddressMode] = useState<AddressInputMode>('map');
  const [addrLabel, setAddrLabel] = useState<AddressLabel>('home');
  const [addrPincode, setAddrPincode] = useState(defaultPincode);
  const [addrCity, setAddrCity] = useState('');
  const [addrHouseNo, setAddrHouseNo] = useState('');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrLandmark, setAddrLandmark] = useState('');
  const [addrLat, setAddrLat] = useState<number>(DEFAULT_MAP_LAT);
  const [addrLng, setAddrLng] = useState<number>(DEFAULT_MAP_LNG);
  const [addrIsDefault, setAddrIsDefault] = useState(true);
  const [savingAddress, setSavingAddress] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);

  const [geoResults, setGeoResults] = useState<GeoPlace[]>([]);
  const [geoSearching, setGeoSearching] = useState(false);
  const [geoSearchedEmpty, setGeoSearchedEmpty] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [verifyingOnMap, setVerifyingOnMap] = useState(false);
  const [verifiedOnMap, setVerifiedOnMap] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);

  const reverseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reverseSeqRef = useRef(0);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchSeqRef = useRef(0);

  useEffect(() => {
    if (!loadingAddresses && addresses.length === 0) {
      setShowAddressForm(true);
    }
  }, [addresses.length, loadingAddresses]);

  useEffect(() => {
    if (defaultPincode && !addrPincode) {
      setAddrPincode(defaultPincode);
    }
  }, [addrPincode, defaultPincode]);

  useEffect(() => {
    return () => {
      if (reverseTimerRef.current) {
        clearTimeout(reverseTimerRef.current);
      }
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
      }
    };
  }, []);

  const applyReverseGeo = useCallback(
    async (lat: number, lng: number) => {
      const seq = ++reverseSeqRef.current;
      try {
        const rev = await runAuthed((client) => client.geoReverse(lat, lng));
        if (seq !== reverseSeqRef.current) {
          return;
        }
        const resolvedStreet = rev.street?.trim() || rev.city?.trim() || '';
        if (resolvedStreet) {
          setAddrStreet(resolvedStreet);
        }
        if (rev.city?.trim()) {
          setAddrCity(rev.city.trim());
        }
        if (rev.pincode && /^\d{6}$/.test(rev.pincode.trim())) {
          setAddrPincode(rev.pincode.trim());
        }
      } catch (err) {
        if (err instanceof SessionExpiredError) {
          throw err;
        }
        // Keep silently captured coordinates even if reverse-geocoding fails.
      }
    },
    [runAuthed],
  );

  const handleModeSwitch = useCallback((nextMode: AddressInputMode) => {
    setAddressMode(nextMode);
    setGeoError(null);
    setGeoMessage(null);
    setAddressError(null);
    setGeoResults([]);
    setGeoSearchedEmpty(false);
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
    if (reverseTimerRef.current) {
      clearTimeout(reverseTimerRef.current);
      reverseTimerRef.current = null;
    }
  }, []);

  const handleUseCurrentLocation = useCallback(async () => {
    setGeoError(null);
    setGeoMessage(null);
    setAddressError(null);
    setLocatingGps(true);
    try {
      const coords = await getCurrentDeviceCoords();
      setAddrLat(coords.lat);
      setAddrLng(coords.lng);
      setGeoResults([]);
      setGeoSearchedEmpty(false);
      await applyReverseGeo(coords.lat, coords.lng);
      setGeoMessage(t.locationDetectedMsg);
    } catch (err) {
      if (!(err instanceof SessionExpiredError)) {
        const message = extractErrorMessage(err, t.genericError);
        setGeoError(message);
        onShowToast?.('error', message);
      }
    } finally {
      setLocatingGps(false);
    }
  }, [applyReverseGeo, onShowToast, t.genericError, t.locationDetectedMsg]);

  const runGeoSearchSuggestions = useCallback(
    async (query: string, reportErrors: boolean) => {
      const trimmed = query.trim();
      if (trimmed.length < 2) {
        setGeoResults([]);
        setGeoSearchedEmpty(false);
        return;
      }

      const seq = ++searchSeqRef.current;
      if (reportErrors) {
        setGeoError(null);
        setGeoMessage(null);
      }
      setGeoSearching(true);
      setGeoSearchedEmpty(false);
      try {
        const results = await runAuthed((client) => client.geoSearch(trimmed));
        if (seq !== searchSeqRef.current) {
          return;
        }
        setGeoResults(results.slice(0, 5));
        setGeoSearchedEmpty(reportErrors && results.length === 0);
      } catch (err) {
        if (seq !== searchSeqRef.current) {
          return;
        }
        if (!(err instanceof SessionExpiredError) && reportErrors) {
          const message = extractErrorMessage(err, t.genericError);
          setGeoError(message);
          onShowToast?.('error', message);
        }
      } finally {
        if (seq === searchSeqRef.current) {
          setGeoSearching(false);
        }
      }
    },
    [onShowToast, runAuthed, t.genericError],
  );

  // Live debounced suggestions while typing street/city in Type Address mode.
  useEffect(() => {
    if (!showAddressForm || addressMode !== 'type' || verifiedOnMap) {
      return;
    }
    const query = buildAddressSearchQuery(addrStreet, addrCity, addrPincode);
    if (addrStreet.trim().length < 3 || query.length < 3) {
      return;
    }
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
    }
    searchTimerRef.current = setTimeout(() => {
      void runGeoSearchSuggestions(query, false);
    }, 500);

    return () => {
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
      }
    };
  }, [
    addrCity,
    addrPincode,
    addrStreet,
    addressMode,
    runGeoSearchSuggestions,
    showAddressForm,
    verifiedOnMap,
  ]);

  const handleSearchPlaces = useCallback(async () => {
    const query = buildAddressSearchQuery(addrStreet, addrCity, addrPincode);
    await runGeoSearchSuggestions(query, true);
  }, [addrCity, addrPincode, addrStreet, runGeoSearchSuggestions]);

  const handleSelectGeoPlace = useCallback((place: GeoPlace) => {
    setAddrLat(place.lat);
    setAddrLng(place.lng);
    const fallbackStreet = place.displayName.split(',')[0]?.trim() || place.displayName;
    setAddrStreet(place.street?.trim() || fallbackStreet);
    if (place.city?.trim()) {
      setAddrCity(place.city.trim());
    }
    if (place.pincode && /^\d{6}$/.test(place.pincode.trim())) {
      setAddrPincode(place.pincode.trim());
    }
    setVerifiedOnMap(true);
    setGeoResults([]);
    setGeoSearchedEmpty(false);
    setGeoError(null);
    setAddressError(null);
  }, []);

  const handleMapLocationPicked = useCallback(
    (pickedLat: number, pickedLng: number) => {
      setAddrLat(pickedLat);
      setAddrLng(pickedLng);
      setGeoError(null);
      setAddressError(null);
      if (reverseTimerRef.current) {
        clearTimeout(reverseTimerRef.current);
      }
      reverseTimerRef.current = setTimeout(() => {
        void applyReverseGeo(pickedLat, pickedLng).catch(() => {
          // Session expiration is already handled by runAuthed.
        });
      }, 400);
    },
    [applyReverseGeo],
  );

  const handleTypedFieldChange = useCallback(
    (setter: (value: string) => void) => (value: string) => {
      setter(value);
      setVerifiedOnMap(false);
      setAddressError(null);
      setGeoError(null);
    },
    [],
  );

  const verifyTypedAddress = useCallback(async (): Promise<VerifiedLocation | null> => {
    const query = buildAddressSearchQuery(addrStreet, addrCity, addrPincode);
    if (query.length < 2) {
      setVerifiedOnMap(false);
      setAddressError(t.addressNotFoundError);
      onShowToast?.('error', t.addressNotFoundError);
      return null;
    }

    setVerifyingOnMap(true);
    setGeoError(null);
    setAddressError(null);
    try {
      const results = await runAuthed((client) => client.geoSearch(query));
      const matched = results.find((place) =>
        doesPlaceMatchTypedAddress(place, {
          street: addrStreet,
          city: addrCity,
          pincode: addrPincode,
        }),
      );

      if (!matched) {
        setVerifiedOnMap(false);
        setAddressError(t.addressNotFoundError);
        onShowToast?.('error', t.addressNotFoundError);
        return null;
      }

      const resolvedCity = addrCity.trim() || matched.city?.trim() || '';
      const resolvedPincode = /^\d{6}$/.test(addrPincode.trim())
        ? addrPincode.trim()
        : matched.pincode && /^\d{6}$/.test(matched.pincode.trim())
          ? matched.pincode.trim()
          : addrPincode.trim();

      setAddrLat(matched.lat);
      setAddrLng(matched.lng);
      if (!addrCity.trim() && resolvedCity) {
        setAddrCity(resolvedCity);
      }
      if (!/^\d{6}$/.test(addrPincode.trim()) && /^\d{6}$/.test(resolvedPincode)) {
        setAddrPincode(resolvedPincode);
      }
      setVerifiedOnMap(true);
      setGeoResults([]);
      setGeoSearchedEmpty(false);

      return {
        lat: matched.lat,
        lng: matched.lng,
        city: resolvedCity,
        pincode: resolvedPincode,
      };
    } catch (err) {
      if (!(err instanceof SessionExpiredError)) {
        const message = extractErrorMessage(err, t.genericError);
        setGeoError(message);
        onShowToast?.('error', message);
      }
      return null;
    } finally {
      setVerifyingOnMap(false);
    }
  }, [
    addrCity,
    addrPincode,
    addrStreet,
    onShowToast,
    runAuthed,
    t.addressNotFoundError,
    t.genericError,
  ]);

  const handleVerifyButtonPress = useCallback(() => {
    void verifyTypedAddress();
  }, [verifyTypedAddress]);

  const handleSaveAddress = useCallback(async () => {
    setAddressError(null);
    const initialCheck = buildAddressPayload({
      label: addrLabel,
      pincode: addrPincode,
      city: addrCity,
      houseNo: addrHouseNo,
      landmark: addrLandmark,
      street: addrStreet,
      lat: addrLat,
      lng: addrLng,
      isDefault: addrIsDefault,
    });

    if (!initialCheck.ok) {
      setAddressError(t.invalidAddressError);
      onShowToast?.('error', t.invalidAddressError);
      return;
    }

    let finalPayload = initialCheck.body;
    if (addressMode === 'type' && !verifiedOnMap) {
      const verified = await verifyTypedAddress();
      if (!verified) {
        return;
      }
      const verifiedPayload = buildAddressPayload({
        label: addrLabel,
        pincode: verified.pincode,
        city: verified.city,
        houseNo: addrHouseNo,
        landmark: addrLandmark,
        street: addrStreet,
        lat: verified.lat,
        lng: verified.lng,
        isDefault: addrIsDefault,
      });
      if (!verifiedPayload.ok) {
        setAddressError(t.invalidAddressError);
        onShowToast?.('error', t.invalidAddressError);
        return;
      }
      finalPayload = verifiedPayload.body;
    }

    setSavingAddress(true);
    try {
      const created = await runAuthed((client) => client.createAddress(finalPayload));
      onAddressCreated(created);
      setShowAddressForm(false);
      setAddrHouseNo('');
      setAddrStreet('');
      setAddrCity('');
      setAddrLandmark('');
      setVerifiedOnMap(false);
      setGeoResults([]);
      setGeoSearchedEmpty(false);
      setGeoMessage(null);
      setGeoError(null);
    } catch (err) {
      if (!(err instanceof SessionExpiredError)) {
        const message = extractErrorMessage(err, t.genericError);
        setAddressError(message);
        onShowToast?.('error', message);
      }
    } finally {
      setSavingAddress(false);
    }
  }, [
    addrCity,
    addrHouseNo,
    addrIsDefault,
    addrLabel,
    addrLandmark,
    addrLat,
    addrLng,
    addrPincode,
    addrStreet,
    addressMode,
    onAddressCreated,
    onShowToast,
    runAuthed,
    t.genericError,
    t.invalidAddressError,
    verifiedOnMap,
    verifyTypedAddress,
  ]);

  const handleDeleteAddress = useCallback(
    async (addressId: string) => {
      try {
        await runAuthed((client) => client.deleteAddress(addressId));
        onAddressDeleted(addressId);
      } catch (err) {
        if (!(err instanceof SessionExpiredError)) {
          const message = extractErrorMessage(err, t.genericError);
          setAddressError(message);
          onShowToast?.('error', message);
        }
      }
    },
    [onAddressDeleted, onShowToast, runAuthed, t.genericError],
  );

  const renderLabelChips = () => (
    <>
      <Text style={sharedStyles.fieldLabel}>{t.addressLabelTitle}</Text>
      <View style={sharedStyles.chipRow}>
        {AddressLabelSchema.options.map((lbl) => (
          <Pressable
            key={lbl}
            style={[sharedStyles.chip, addrLabel === lbl && sharedStyles.chipActive]}
            onPress={() => setAddrLabel(lbl)}
          >
            <Text style={[sharedStyles.chipText, addrLabel === lbl && sharedStyles.chipTextActive]}>
              {t.addressLabels[lbl]}
            </Text>
          </Pressable>
        ))}
      </View>
    </>
  );

  const isBusy = savingAddress || verifyingOnMap;

  return (
    <View style={sharedStyles.card}>
      <View style={sharedStyles.rowBetween}>
        <Text style={sharedStyles.sectionTitle}>{t.savedAddressesTitle}</Text>
        <Pressable onPress={() => setShowAddressForm((prev) => !prev)} testID="toggle-add-address">
          <Text style={styles.linkText}>
            {showAddressForm ? t.hideAddressForm : t.addAddressButton}
          </Text>
        </Pressable>
      </View>

      {loadingAddresses ? (
        <ActivityIndicator size="small" color={COLORS.primary} />
      ) : addresses.length === 0 ? (
        <Text style={sharedStyles.metaText}>{t.noAddressesYet}</Text>
      ) : (
        addresses.map((addr) => {
          const active = addr.id === selectedAddressId;
          return (
            <Pressable
              key={addr.id}
              style={[sharedStyles.subCard, active && sharedStyles.subCardSelected]}
              onPress={() => onSelectAddress(addr.id)}
              testID={`address-card-${addr.id}`}
            >
              <View style={sharedStyles.rowBetween}>
                <Text style={styles.addrTitle}>
                  {t.addressLabels[addr.label]} · {addr.pincode}
                  {addr.isDefault ? ' ★' : ''}
                </Text>
                <Pressable onPress={() => void handleDeleteAddress(addr.id)}>
                  <Text style={styles.deleteText}>{t.deleteAddress}</Text>
                </Pressable>
              </View>
              <Text style={sharedStyles.metaText}>
                {addr.houseNo}, {addr.street}
                {addr.landmark ? ` (${addr.landmark})` : ''}
              </Text>
            </Pressable>
          );
        })
      )}

      {showAddressForm ? (
        <View style={styles.formBox}>
          <View style={styles.segmentedControl} testID="address-mode-toggle">
            <Pressable
              style={[styles.segmentButton, addressMode === 'map' && styles.segmentButtonActive]}
              onPress={() => handleModeSwitch('map')}
              testID="address-mode-map"
            >
              <Text
                style={[
                  styles.segmentButtonText,
                  addressMode === 'map' && styles.segmentButtonTextActive,
                ]}
              >
                {t.pinpointOnMapMode}
              </Text>
            </Pressable>
            <Pressable
              style={[styles.segmentButton, addressMode === 'type' && styles.segmentButtonActive]}
              onPress={() => handleModeSwitch('type')}
              testID="address-mode-type"
            >
              <Text
                style={[
                  styles.segmentButtonText,
                  addressMode === 'type' && styles.segmentButtonTextActive,
                ]}
              >
                {t.typeAddressMode}
              </Text>
            </Pressable>
          </View>

          {addressMode === 'map' ? (
            <>
              <View style={styles.locationToolbar}>
                <Pressable
                  style={[sharedStyles.accentButton, locatingGps && sharedStyles.buttonDisabled]}
                  onPress={() => void handleUseCurrentLocation()}
                  disabled={locatingGps}
                  testID="use-current-location-button"
                >
                  <Text style={sharedStyles.primaryButtonText}>
                    {locatingGps ? t.locatingLabel : t.useCurrentLocation}
                  </Text>
                </Pressable>
              </View>

              {geoError ? <Text style={sharedStyles.errorBanner}>{geoError}</Text> : null}
              {geoMessage ? <Text style={sharedStyles.successBanner}>{geoMessage}</Text> : null}

              <OsmMap
                mode="picker"
                lat={addrLat}
                lng={addrLng}
                height={220}
                onLocationPicked={handleMapLocationPicked}
                testID="address-picker-map"
              />
              <Text style={[sharedStyles.mutedText, styles.geoHint]}>{t.mapPickerHint}</Text>

              {renderLabelChips()}

              <Text style={sharedStyles.fieldLabel}>{t.houseNoLabel}</Text>
              <TextInput
                style={sharedStyles.input}
                value={addrHouseNo}
                onChangeText={setAddrHouseNo}
                placeholder={t.houseNoPlaceholder}
                placeholderTextColor={COLORS.placeholder}
                testID="map-house-no-input"
              />

              <Text style={sharedStyles.fieldLabel}>{t.streetLabel}</Text>
              <TextInput
                style={sharedStyles.input}
                value={addrStreet}
                onChangeText={setAddrStreet}
                placeholder={t.streetPlaceholder}
                placeholderTextColor={COLORS.placeholder}
                testID="map-street-input"
              />

              <Text style={sharedStyles.fieldLabel}>{t.cityLabel}</Text>
              <TextInput
                style={sharedStyles.input}
                value={addrCity}
                onChangeText={setAddrCity}
                placeholder={t.cityPlaceholder}
                placeholderTextColor={COLORS.placeholder}
                testID="map-city-input"
              />

              <Text style={sharedStyles.fieldLabel}>{t.pincodeFieldLabel}</Text>
              <TextInput
                style={sharedStyles.input}
                value={addrPincode}
                onChangeText={setAddrPincode}
                placeholder={t.pincodePlaceholder}
                placeholderTextColor={COLORS.placeholder}
                keyboardType="number-pad"
                maxLength={6}
                testID="map-pincode-input"
              />

              <Text style={sharedStyles.fieldLabel}>{t.landmarkLabel}</Text>
              <TextInput
                style={sharedStyles.input}
                value={addrLandmark}
                onChangeText={setAddrLandmark}
                placeholder={t.landmarkPlaceholder}
                placeholderTextColor={COLORS.placeholder}
                testID="map-landmark-input"
              />
            </>
          ) : (
            <>
              {renderLabelChips()}

              <Text style={sharedStyles.fieldLabel}>{t.houseNoLabel}</Text>
              <TextInput
                style={sharedStyles.input}
                value={addrHouseNo}
                onChangeText={setAddrHouseNo}
                placeholder={t.houseNoPlaceholder}
                placeholderTextColor={COLORS.placeholder}
                testID="type-house-no-input"
              />

              <Text style={sharedStyles.fieldLabel}>{t.streetLabel}</Text>
              <View style={styles.inlineRow}>
                <TextInput
                  style={[sharedStyles.input, styles.flexInput]}
                  value={addrStreet}
                  onChangeText={handleTypedFieldChange(setAddrStreet)}
                  placeholder={t.streetPlaceholder}
                  placeholderTextColor={COLORS.placeholder}
                  returnKeyType="search"
                  onSubmitEditing={() => void handleSearchPlaces()}
                  testID="type-street-input"
                />
                <Pressable
                  style={[
                    sharedStyles.secondaryButton,
                    geoSearching && sharedStyles.buttonDisabled,
                  ]}
                  onPress={() => void handleSearchPlaces()}
                  disabled={geoSearching}
                  testID="geo-search-button"
                >
                  <Text style={sharedStyles.secondaryButtonText}>
                    {geoSearching ? t.searchingPlaces : t.searchButton}
                  </Text>
                </Pressable>
              </View>

              {geoSearchedEmpty ? (
                <Text style={[sharedStyles.mutedText, styles.geoHint]}>{t.noPlacesFound}</Text>
              ) : null}

              {geoResults.length > 0 ? (
                <View style={styles.suggestionsList} testID="geo-suggestions-list">
                  {geoResults.map((place) => (
                    <Pressable
                      key={place.placeId}
                      style={styles.suggestionItem}
                      onPress={() => handleSelectGeoPlace(place)}
                      testID={`geo-suggestion-${place.placeId}`}
                    >
                      <Text style={styles.suggestionText} numberOfLines={2}>
                        {place.displayName}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              <Text style={sharedStyles.fieldLabel}>{t.cityLabel}</Text>
              <TextInput
                style={sharedStyles.input}
                value={addrCity}
                onChangeText={handleTypedFieldChange(setAddrCity)}
                placeholder={t.cityPlaceholder}
                placeholderTextColor={COLORS.placeholder}
                testID="type-city-input"
              />

              <Text style={sharedStyles.fieldLabel}>{t.pincodeFieldLabel}</Text>
              <TextInput
                style={sharedStyles.input}
                value={addrPincode}
                onChangeText={handleTypedFieldChange(setAddrPincode)}
                placeholder={t.pincodePlaceholder}
                placeholderTextColor={COLORS.placeholder}
                keyboardType="number-pad"
                maxLength={6}
                testID="type-pincode-input"
              />

              <Text style={sharedStyles.fieldLabel}>{t.landmarkLabel}</Text>
              <TextInput
                style={sharedStyles.input}
                value={addrLandmark}
                onChangeText={setAddrLandmark}
                placeholder={t.landmarkPlaceholder}
                placeholderTextColor={COLORS.placeholder}
                testID="type-landmark-input"
              />

              <View style={styles.verifyRow}>
                <Pressable
                  style={[
                    sharedStyles.secondaryButton,
                    verifyingOnMap && sharedStyles.buttonDisabled,
                  ]}
                  onPress={handleVerifyButtonPress}
                  disabled={verifyingOnMap || savingAddress}
                  testID="verify-address-button"
                >
                  <Text style={sharedStyles.secondaryButtonText}>
                    {verifyingOnMap ? t.verifyingOnMap : t.verifyOnMapButton}
                  </Text>
                </Pressable>
              </View>

              {geoError ? <Text style={sharedStyles.errorBanner}>{geoError}</Text> : null}

              {verifiedOnMap ? (
                <View style={styles.verifiedPreviewBox} testID="verified-address-preview">
                  <Text style={sharedStyles.successBanner} testID="verified-on-map-badge">
                    {t.verifiedOnMapLabel}
                  </Text>
                  <OsmMap
                    mode="tracking"
                    lat={addrLat}
                    lng={addrLng}
                    height={150}
                    destinationLabel={addrStreet.trim() || t.mapDestinationLabel}
                    testID="verified-address-map"
                  />
                </View>
              ) : null}
            </>
          )}

          <Pressable style={styles.checkRow} onPress={() => setAddrIsDefault((prev) => !prev)}>
            <View style={[styles.checkBox, addrIsDefault && styles.checkBoxActive]}>
              {addrIsDefault ? <Text style={styles.checkTick}>✓</Text> : null}
            </View>
            <Text style={sharedStyles.metaText}>{t.makeDefaultAddress}</Text>
          </Pressable>

          {addressError ? (
            <Text style={sharedStyles.errorBanner} testID="address-error-banner">
              {addressError}
            </Text>
          ) : null}

          <Pressable
            style={[sharedStyles.accentButton, isBusy && sharedStyles.buttonDisabled]}
            onPress={() => void handleSaveAddress()}
            disabled={isBusy}
            testID="save-address-button"
          >
            <Text style={sharedStyles.primaryButtonText}>
              {verifyingOnMap
                ? t.verifyingOnMap
                : savingAddress
                  ? t.savingAddress
                  : t.saveAddressButton}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  linkText: {
    color: COLORS.accent,
    fontSize: 13,
    fontWeight: '600',
  },
  addrTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  deleteText: {
    color: COLORS.errorText,
    fontSize: 12,
    fontWeight: '600',
  },
  formBox: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 10,
    padding: 4,
    gap: 4,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  segmentButton: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentButtonActive: {
    backgroundColor: COLORS.primary,
  },
  segmentButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  segmentButtonTextActive: {
    color: COLORS.white,
  },
  locationToolbar: {
    marginBottom: 10,
  },
  geoHint: {
    marginTop: 6,
    marginBottom: 12,
  },
  suggestionsList: {
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 8,
    backgroundColor: COLORS.surface,
    marginBottom: 10,
    overflow: 'hidden',
  },
  suggestionItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  suggestionText: {
    fontSize: 13,
    color: COLORS.text,
  },
  verifyRow: {
    marginBottom: 12,
  },
  verifiedPreviewBox: {
    marginBottom: 12,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  checkBox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: COLORS.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBoxActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  checkTick: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '700',
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  flexInput: {
    flex: 1,
  },
});
