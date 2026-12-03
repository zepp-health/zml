# Plugin architecture

Each of `BaseApp`, `BasePage` and `BaseSideService` owns a registry. Calling a base constructor installs a fresh set of hooks on the new instance.

`use(plugin, ...args)` accepts a factory or an object mixin. Registering the same reference with the same arguments twice installs it once. To declare a dependency, assign a stable string ID to each factory before registration.

```js
import { BasePage } from '@zeppos/zml/base-page'

function preferences() {
  return { unit() { return 'km' } }
}
preferences.pluginId = 'weather.preferences'

function distanceLabel(page) {
  const unit = page.unit()
  return { formatDistance(value) { return value + ' ' + unit } }
}
distanceLabel.pluginId = 'weather.distance'
distanceLabel.requires = ['weather.preferences']

BasePage.use(distanceLabel).use(preferences)
```

At construction, ZML checks dependencies and installs the earliest registered plugin whose requirements are satisfied. Methods become available to the next factory immediately. Later methods with the same name take precedence. Registrations made during installation affect subsequent instances. Restarting a destroyed instance reruns its original factories in dependency order to acquire fresh resources.

Startup, build, resume and run hooks execute in installation order, followed by the application hook. Pause and destroy run the application hook first, followed by plugin hooks in reverse order. Dependencies that initialize asynchronously should expose their readiness promise to consumers.

IDs are local to the host. Duplicate IDs fail at registration. Missing dependencies and cycles fail before factories run. A named factory failure stops installation and propagates the original exception. Legacy unnamed factories retain their existing error isolation. Acquire resources in the startup hook and release them in `onDestroy`. A factory that acquires resources during construction can return a destroy-only hook to participate in installation rollback.

Device pages read messaging and file-transfer capabilities from App global data during page initialization. Register their App providers before starting the page. The page Disposable plugin depends on the local `zml.global` plugin and reads the App's `$m.Dispose` when its factory creates the page disposer. The helper entry can be imported early. Creating a disposable class or reading the App's error constructor requires the App provider. BgService entries may be imported early. Their App provider must exist when installing a consumer factory or first using a service handle. Each runtime page and service module owns its subscriptions. The full device entries include global scope management. Users of the bare device entries can explicitly register the App and Page plugins from `@zeppos/zml/3.0/module/global/plugin/app` and `@zeppos/zml/3.0/module/global/plugin/page`.

The full companion entry installs file selection support. Implement `onInputFile(event)` to receive selected files. A file selection or settings change that starts the service is delivered after synchronous initialization, ahead of subsequently queued events.

Device Disposable support is optional. Register its App and Page plugins to attach application cleanup objects to either scope. Page teardown and startup rollback dispose page resources and remove the page from the App disposer. With matching plugins, App teardown also disposes any pages still registered. A cleanup token from `Disposable.create(fn)` clears its callback on first disposal. Messaging, file transfer, background services and companion subscriptions use their own lifecycle hooks.

## Device App Service communication and permissions

Declare `device:os.bg_service` in the app permissions and list the service file under `app-service.services`. Use that file path in `BgService.instance(file)`.

- `start` and `postEvent` resolve permission before querying running services. A cold start delivers its parameters to `onInit`. An active service receives them through `onEvent`. ZML reserves the query keys `_u`, `_s` and `_a`. Native commands for the same file run in sequence.
- A handle's `postMessage` reaches the initialized service registered for that file. The service's `BgService.postMessage` reaches all pages subscribed to the same file. Register the listener before sending.
- ZML supplies the route on startup. For system restoration or direct native starts, use `BasePage.use(appServicePlugin, 'app-service/main.bg-service')` in the service entry. Service messaging is available from the application's `onInit` hook.
- Concurrent requests for the same permission share a pending prompt. Stopping cancels waiting starts for that file. Status queries and stops do not prompt. A native stop requires an existing grant. Page destruction releases its callbacks and allows the background service to keep running.

## File and message ownership

With no `onReceivedFile` listener, files stay in the native inbox, subject to its capacity. After the first listener registers, queued files are delivered in order after synchronous initialization. Device notifications indicate the start of a transfer. Companion notifications indicate completion. A queued device file may already be complete when delivered, so check `file.readyState`.

`sendFile(path, params?)` returns the native task. Page teardown removes its inbox subscription. When attaching `progress` or `change` listeners to a task, retain their references and remove them with the task's `off` method during teardown.

For companion services sharing a connection, the earliest active instance handles the built-in HTTP proxy. Custom requests reach active instances with an `onRequest` handler. Only the first valid reply is sent. Handlers sharing a connection should reply only to methods they own. A request with no registered handler receives an error. Destroying a page rejects its pending requests and invalidates its saved reply callbacks, including after the page reopens.
