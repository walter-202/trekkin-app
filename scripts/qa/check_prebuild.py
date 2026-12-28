"""Check the generated iOS project and the SDK-specific camera declarations."""
import argparse
import json
import plistlib
import re
from pathlib import Path
from xml.etree import ElementTree

def run(repo, project):
    config = json.loads((repo / 'app.json').read_text())['expo']
    plugins = {item[0]:item[1] for item in config['plugins'] if isinstance(item,list)}
    location = plugins['expo-location']
    picker = plugins['expo-image-picker']
    plist_file, = project.glob('*/Info.plist')
    plist = plistlib.loads(plist_file.read_bytes())
    xcode, = project.glob('*.xcodeproj/project.pbxproj')
    pbxproj = xcode.read_text()
    pods = json.loads((project / 'Podfile.properties.json').read_text())
    check = {}
    def validate(label, value, ok):
        assert ok, (label,value)
        check[label] = value
    validate('Versión iOS',plist['CFBundleShortVersionString'],plist['CFBundleShortVersionString']==config['version'])
    validate('Compilación iOS',plist['CFBundleVersion'],plist['CFBundleVersion']==config['ios']['buildNumber'])
    expected = {'NSLocationAlwaysUsageDescription':location['locationAlwaysPermission'],
                'NSLocationAlwaysAndWhenInUseUsageDescription':location['locationAlwaysAndWhenInUsePermission'],
                'NSLocationWhenInUseUsageDescription':location['locationWhenInUsePermission'],
                'NSCameraUsageDescription':picker['cameraPermission'],
                'NSPhotoLibraryUsageDescription':picker['photosPermission']}
    for field, desc in expected.items():
        validate(field, plist[field], isinstance(desc, str) and desc.strip() and plist[field]==desc)
    full = plist['NSLocationTemporaryUsageDescriptionDictionary']['ExpoLocationFullAccuracy']
    validate('Precisión GPS temporal', full, bool(full.strip()) and full==location['locationFullAccuracyPermission'])
    validate('UIBackgroundModes', plist['UIBackgroundModes'], 'location' in plist['UIBackgroundModes'])
    validate('Micrófono', 'Excluido', picker['microphonePermission'] is False and 'NSMicrophoneUsageDescription' not in plist)
    validate('Movimiento', 'Excluido', 'NSMotionUsageDescription' not in plist and pods['expo.location.motionActivityEnabled']=='false')
    scheme=config['scheme']
    validate('Esquema de enlace',scheme,any(scheme in entry['CFBundleURLSchemes'] for entry in plist['CFBundleURLTypes']))
    bundle=config['ios']['bundleIdentifier']
    validate('Bundle ID',bundle,pbxproj.count(f'PRODUCT_BUNDLE_IDENTIFIER = "{bundle}";')>=2)
    target = sorted(set(re.findall('IPHONEOS_DEPLOYMENT_TARGET = ([0-9.]+);',pbxproj)))
    validate('Destino mínimo en Xcode',target,len(target)==1)
    android = repo/'node_modules/expo-image-picker/android/src/main'
    uses = ElementTree.parse(android/'AndroidManifest.xml').getroot().findall('uses-permission')
    prefix = '{http://schemas.android.com/apk/res/android}'
    permissions = {item.attrib[prefix+'name']:item.get(prefix+'maxSdkVersion') for item in uses}
    validate('Android • declaración del módulo',permissions,'android.permission.CAMERA' in permissions and 'android.permission.RECORD_AUDIO' not in permissions)
    module = (android/'java/expo/modules/imagepicker/ImagePickerModule.kt').read_text()
    validate('Android • condición de escritura de Expo ImagePicker', 'WRITE_EXTERNAL_STORAGE con API <29','Manifest.permission.WRITE_EXTERNAL_STORAGE.takeIf { Build.VERSION.SDK_INT < Build.VERSION_CODES.Q }' in module)
    validate('Android • selección individual', 'PickVisualMedia', 'PickVisualMedia().createIntent' in (android/'java/expo/modules/imagepicker/contracts/ImageLibraryContract.kt').read_text())
    print(json.dumps({'metodo':'Inspección de archivos generados por Expo y fuentes del módulo de cámara. No ejecuta iOS ni Android.', 'verificaciones':len(check),'resultado':'OK','datos':check},indent=2,ensure_ascii=False))

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('repo',type=Path)
    parser.add_argument('ios',type=Path)
    args=parser.parse_args()
    run(args.repo,args.ios)
