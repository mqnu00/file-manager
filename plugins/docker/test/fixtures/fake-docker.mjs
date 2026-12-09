#!/usr/bin/env node
/**
 * 假 docker CLI：后端测试用。
 *
 * 按参数分派到固定的 JSON 夹具，让后端测试不依赖真实 Docker daemon。
 * 通过 FAKE_DOCKER_MODE=down 可模拟「daemon 未运行」的告警输出。
 */
const args = process.argv.slice(2);
const mode = process.env.FAKE_DOCKER_MODE || 'up';

if (mode === 'down') {
  process.stderr.write('Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?\n');
  process.exit(1);
}

const out = (value) => process.stdout.write(`${typeof value === 'string' ? value : JSON.stringify(value)}\n`);

const CONTAINER_ID = 'c7ee386e46b7a1c2d3e4f50617283940aabbccddeeff00112233445566778899';
const EXITED_ID = 'a1b2c3d4e5f6a1b2c3d4e5f6a7b8c9d0aabbccddeeff00112233445566778899';
const IMAGE_ID = 'sha256:2117b0ececc0b40e46035576ace4d8a2aac7ddf227bf241d9e4f806533f6c230';

const containers = [
  {
    Id: CONTAINER_ID,
    Created: '2026-12-08T08:04:56.123456789Z',
    Path: 'uvicorn',
    Args: ['app:app', '--host', '0.0.0.0'],
    State: {
      Status: 'running',
      Running: true,
      Paused: false,
      Restarting: false,
      OOMKilled: false,
      Dead: false,
      Pid: 4242,
      ExitCode: 0,
      Error: '',
      StartedAt: '2026-12-08T08:04:57.000000000Z',
      FinishedAt: '0001-01-01T00:00:00Z',
      Health: {
        Status: 'healthy',
        FailingStreak: 0,
        Log: [
          { Start: '2026-12-08T09:00:00.000000000Z', End: '2026-12-08T09:00:01.000000000Z', ExitCode: 0, Output: 'ok\n' },
        ],
      },
    },
    Image: IMAGE_ID,
    Name: '/web-app',
    RestartCount: 0,
    Driver: 'overlay2',
    LogPath: '/var/lib/docker/containers/x/x-json.log',
    Config: {
      Hostname: 'web',
      User: '1000:1000',
      Image: 'demo/web:latest',
      Cmd: ['app:app', '--host', '0.0.0.0'],
      Entrypoint: null,
      WorkingDir: '/app',
      Env: ['PATH=/usr/local/bin', 'TZ=Asia/Shanghai'],
      Labels: { 'com.docker.compose.project': 'demo', 'com.docker.compose.service': 'web' },
      ExposedPorts: { '8000/tcp': {} },
    },
    HostConfig: {
      NetworkMode: 'demo_default',
      Privileged: false,
      RestartPolicy: { Name: 'unless-stopped', MaximumRetryCount: 0 },
      Memory: 0,
      MemorySwap: 0,
      NanoCpus: 0,
      PidsLimit: null,
      LogConfig: { Type: 'json-file', Config: {} },
    },
    Mounts: [
      {
        Type: 'volume',
        Name: 'demo_data',
        Source: '/var/lib/docker/volumes/demo_data/_data',
        Destination: '/app/data',
        Mode: 'rw',
        RW: true,
        Propagation: '',
      },
    ],
    NetworkSettings: {
      Ports: {
        '8000/tcp': [
          { HostIp: '0.0.0.0', HostPort: '8080' },
          { HostIp: '::', HostPort: '8080' },
        ],
        '9000/tcp': null,
      },
      Networks: {
        demo_default: {
          IPAddress: '172.20.0.2',
          Gateway: '172.20.0.1',
          MacAddress: '02:42:ac:14:00:02',
        },
      },
    },
  },
  {
    Id: EXITED_ID,
    Created: '2026-12-07T08:00:00.000000000Z',
    Path: 'sleep',
    Args: ['infinity'],
    State: {
      Status: 'exited',
      Running: false,
      Paused: false,
      Restarting: false,
      OOMKilled: false,
      Dead: false,
      Pid: 0,
      ExitCode: 137,
      Error: '',
      StartedAt: '2026-12-07T08:00:01.000000000Z',
      FinishedAt: '2026-12-07T10:00:00.000000000Z',
      Health: undefined,
    },
    Image: 'sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    Name: '/batch-job',
    RestartCount: 2,
    Config: {
      Hostname: 'batch',
      User: '',
      Image: 'busybox:latest',
      Cmd: ['sleep', 'infinity'],
      Entrypoint: null,
      WorkingDir: '/',
      Env: [],
      Labels: {},
    },
    HostConfig: { NetworkMode: 'bridge', Privileged: false, RestartPolicy: { Name: 'no' } },
    Mounts: [],
    NetworkSettings: { Ports: {}, Networks: { bridge: { IPAddress: '', Gateway: '172.17.0.1', MacAddress: '' } } },
  },
];

function handle() {
  const [first, ...rest] = args;

  if (first === 'version') return out({ Client: { Version: '27.0.3' }, Server: { Version: '27.0.3', ApiVersion: '1.46', MinAPIVersion: '1.24', GoVersion: 'go1.21.12', GitCommit: 'abc', Os: 'linux', Arch: 'amd64', KernelVersion: '6.8.0-149-generic', BuildTime: '2024-06-27T00:00:00Z' } });

  if (first === 'info') {
    return out({
      Name: 'test-host',
      Containers: 2,
      ContainersRunning: 1,
      ContainersPaused: 0,
      ContainersStopped: 1,
      Images: 2,
      Driver: 'overlay2',
      LoggingDriver: 'json-file',
      CgroupDriver: 'systemd',
      CgroupVersion: '2',
      KernelVersion: '6.8.0-149-generic',
      OperatingSystem: 'Ubuntu 22.04.5 LTS',
      OSVersion: '22.04',
      OSType: 'linux',
      Architecture: 'x86_64',
      NCPU: 4,
      MemTotal: 7718014976,
      DockerRootDir: '/var/lib/docker',
      DefaultRuntime: 'runc',
      LiveRestoreEnabled: true,
      ExperimentalBuild: false,
      ServerVersion: '27.0.3',
      SecurityOptions: ['name=apparmor'],
      Plugins: { Volume: ['local'], Network: ['bridge', 'host'], Log: ['json-file', 'local'] },
      Swarm: { LocalNodeState: 'inactive', ControlAvailable: false, NodeID: '', RemoteManagers: null },
      Warnings: [],
    });
  }

  if (first === 'system' && rest[0] === 'df' && rest.includes('-v')) {
    return out({
      Images: [
        { ID: IMAGE_ID, Repository: 'demo/web', Tag: 'latest', Size: '185MB', Containers: '1', CreatedAt: '2026-12-08 16:04:56 +0800 CST' },
      ],
      Containers: [],
      Volumes: [{ Name: 'demo_data', Driver: 'local', Links: '1', Size: '12MB', Mountpoint: '/var/lib/docker/volumes/demo_data/_data' }],
      BuildCache: [],
    });
  }

  if (first === 'system' && rest[0] === 'df') {
    return out(
      [
        { Type: 'Images', TotalCount: '2', Active: '1', Size: '370MB', Reclaimable: '185MB (50%)' },
        { Type: 'Containers', TotalCount: '2', Active: '1', Size: '12MB', Reclaimable: '0B (0%)' },
        { Type: 'Local Volumes', TotalCount: '1', Active: '1', Size: '12MB', Reclaimable: '0B (0%)' },
        { Type: 'Build Cache', TotalCount: '0', Active: '0', Size: '0B', Reclaimable: '0B' },
      ]
        .map((row) => JSON.stringify(row))
        .join('\n'),
    );
  }

  if (first === 'ps') {
    if (rest.includes('-aq') || rest.includes('-a')) return out(`${CONTAINER_ID}\n${EXITED_ID}`);
  }

  if (first === 'inspect') {
    // 形如 `inspect --type container <id> [<id> ...]`：按 id 列表返回，与真实 docker 一致
    const ids = rest.filter((arg) => arg !== '--type' && arg !== 'container' && !arg.startsWith('--'));
    const all = containers;
    const byId = new Map(all.map((item) => [item.Id, item]));
    const aliases = new Map([['8080', containers[0]]]);
    const picked = ids.map((id) => byId.get(id) ?? aliases.get(id)).filter(Boolean);
    return out(JSON.stringify(picked.length > 0 ? picked : all));
  }

  if (first === 'images') {
    return out(
      [
        { ID: IMAGE_ID, Repository: 'demo/web', Tag: 'latest', Digest: '<none>', CreatedAt: '2026-12-08 16:04:56 +0800 CST', CreatedSince: '10 minutes ago', Size: '185MB', Containers: 'N/A' },
        { ID: 'sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', Repository: '<none>', Tag: '<none>', Digest: '<none>', CreatedAt: '2026-12-07 08:00:00 +0800 CST', CreatedSince: '1 day ago', Size: '5MB', Containers: 'N/A' },
      ]
        .map((row) => JSON.stringify(row))
        .join('\n'),
    );
  }

  if (first === 'image' && rest[0] === 'inspect') {
    return out(
      JSON.stringify([
        {
          Id: IMAGE_ID,
          RepoTags: ['demo/web:latest'],
          RepoDigests: ['demo/web@sha256:deadbeef'],
          Created: '2026-12-08T08:04:56.000000000Z',
          Author: '',
          Architecture: 'amd64',
          Os: 'linux',
          Size: 194000000,
          RootFS: { Type: 'layers', Layers: ['sha256:l1', 'sha256:l2', 'sha256:l3'] },
          Config: {
            Entrypoint: ['/entrypoint.sh'],
            Cmd: ['app:app'],
            Env: ['PATH=/usr/local/bin'],
            WorkingDir: '/app',
            User: 'root',
            ExposedPorts: { '8000/tcp': {} },
            Labels: { 'com.example.demo': '1' },
          },
        },
      ]),
    );
  }

  if (first === 'network' && rest[0] === 'ls') {
    return out(
      [{ ID: 'aabbccddeeff', Name: 'demo_default', Driver: 'bridge', Scope: 'local', IPv6: 'false', Internal: 'false', Labels: '', CreatedAt: '2026-12-07 08:00:00 +0800 CST' }]
        .map((row) => JSON.stringify(row))
        .join('\n'),
    );
  }

  if (first === 'network' && rest[0] === 'inspect') {
    return out(
      JSON.stringify([
        {
          Name: 'demo_default',
          Id: 'aabbccddeeff00112233445566778899aabbccddeeff00112233445566778899',
          Created: '2026-12-07T00:00:00.000000000Z',
          Scope: 'local',
          Driver: 'bridge',
          EnableIPv6: false,
          IPAM: { Driver: 'default', Config: [{ Subnet: '172.20.0.0/16', Gateway: '172.20.0.1' }] },
          Internal: false,
          Attachable: false,
          Ingress: false,
          Containers: {
            [CONTAINER_ID]: { Name: 'web-app', IPv4Address: '172.20.0.2/16', IPv6Address: '', MacAddress: '02:42:ac:14:00:02' },
          },
          Options: {},
          Labels: { 'com.docker.compose.project': 'demo' },
        },
      ]),
    );
  }

  if (first === 'volume' && rest[0] === 'ls') {
    return out(
      [{ Name: 'demo_data', Driver: 'local', Mountpoint: '/var/lib/docker/volumes/demo_data/_data', Scope: 'local', Labels: '' }]
        .map((row) => JSON.stringify(row))
        .join('\n'),
    );
  }

  if (first === 'stats') {
    return out(
      JSON.stringify({
        ID: CONTAINER_ID,
        Name: 'web-app',
        CPUPerc: '3.21%',
        MemUsage: '120.5MiB / 7.188GiB',
        MemPerc: '1.64%',
        NetIO: '1.2MB / 340kB',
        BlockIO: '0B / 12MB',
        PIDs: '9',
      }),
    );
  }

  if (first === 'logs') {
    return out('2026-12-08 16:00:00 INFO app started\n2026-12-08 16:00:01 INFO listening on 8000');
  }

  process.stderr.write(`fake-docker: 未覆盖的命令 ${args.join(' ')}\n`);
  process.exit(1);
}

handle();
