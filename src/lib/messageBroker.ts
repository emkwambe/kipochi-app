// src/lib/messageBroker.ts
import { Kafka, logLevel as KafkaLogLevel } from 'kafkajs';
import amqp from 'amqplib';

// --- Kafka Configuration ---
let kafkaProducer: Kafka['producer'] | undefined;
let kafkaConsumer: Kafka['consumer'] | undefined;

const kafkaBroker = process.env.KAFKA_BROKER; // e.g., "localhost:9092" or "broker1:9092,broker2:9092"
const kafkaClientId = process.env.KAFKA_CLIENT_ID || 'kipochi-app';
const kafkaGroupId = process.env.KAFKA_GROUP_ID || 'kipochi-group';

if (kafkaBroker) {
  try {
    const kafka = new Kafka({
      clientId: kafkaClientId,
      brokers: kafkaBroker.split(','),
      logLevel: KafkaLogLevel.WARN, // Adjust as needed (ERROR, WARN, INFO, DEBUG)
      // Add SSL/SASL configuration here if your Kafka broker requires it
      // ssl: true,
      // sasl: { mechanism: 'plain', username: 'xxx', password: 'yyy' }
    });

    kafkaProducer = kafka.producer({
      allowAutoTopicCreation: true, // Set to false in production if topics should be pre-created
    });
    // kafkaProducer.connect() // Connect when needed or at app startup

    kafkaConsumer = kafka.consumer({ groupId: kafkaGroupId });
    // kafkaConsumer.connect() // Connect when needed or at app startup
    // kafkaConsumer.subscribe({ topic: 'some-topic', fromBeginning: true }) // Subscribe to topics

    console.info('Kafka client configured. Producer and Consumer initialized (not yet connected).');

    kafkaProducer.on('connect', () => console.info('Kafka Producer connected successfully.'));
    kafkaProducer.on('disconnect', () => console.warn('Kafka Producer disconnected.'));
    kafkaConsumer.on('connect', () => console.info('Kafka Consumer connected successfully.'));
    kafkaConsumer.on('disconnect', () => console.warn('Kafka Consumer disconnected.'));
    // Handle other Kafka events like 'producer.network.request_timeout', 'consumer.crash', etc.

  } catch (error) {
    console.error('Failed to initialize Kafka client:', error);
  }
} else {
  console.warn(
    'KAFKA_BROKER environment variable is not set. Kafka client will not be initialized.'
  );
}

// --- RabbitMQ Configuration ---
let rabbitMQChannel: amqp.Channel | undefined;
let rabbitMQConnection: amqp.Connection | undefined;

const rabbitMQUrl = process.env.RABBITMQ_URL; // e.g., "amqp://localhost" or "amqp://user:pass@host:port/vhost"

if (rabbitMQUrl) {
  // Function to connect and create channel, can be called at startup or on demand
  const connectRabbitMQ = async () => {
    try {
      rabbitMQConnection = await amqp.connect(rabbitMQUrl);
      rabbitMQChannel = await rabbitMQConnection.createChannel();
      console.info('RabbitMQ connected and channel created successfully.');

      rabbitMQConnection.on('error', (err) => {
        console.error('RabbitMQ connection error:', err.message);
        // Implement reconnection logic if needed
      });
      rabbitMQConnection.on('close', () => {
        console.warn('RabbitMQ connection closed. Attempting to reconnect...');
        // Implement reconnection logic if needed
        // setTimeout(connectRabbitMQ, 5000); // Example simple reconnect
      });

      // You can assert exchanges and queues here if needed
      // await rabbitMQChannel.assertExchange('kipochi_exchange', 'direct', { durable: true });
      // await rabbitMQChannel.assertQueue('kipochi_queue', { durable: true });
      // await rabbitMQChannel.bindQueue('kipochi_queue', 'kipochi_exchange', 'routing_key');

    } catch (error) {
      console.error('Failed to connect to RabbitMQ or create channel:', error);
      // Handle error, possibly retry connection
    }
  };
  // connectRabbitMQ(); // Optionally connect at startup
  console.info('RabbitMQ client configured (not yet connected). Call connectRabbitMQ() to establish connection.');

} else {
  console.warn(
    'RABBITMQ_URL environment variable is not set. RabbitMQ client will not be initialized.'
  );
}


// Placeholder functions for interacting with the message brokers
// These would be expanded with actual message sending/receiving logic

// Kafka Producer Example
export const sendKafkaMessage = async (topic: string, messages: Array<{ key?: string; value: string }>) => {
  if (!kafkaProducer) {
    console.warn('Kafka producer is not initialized. Message not sent.');
    return false;
  }
  try {
    if (!kafkaProducer.events.CONNECT) { // Simple check, real check might be more robust
        await kafkaProducer.connect();
    }
    await kafkaProducer.send({ topic, messages });
    console.info(`Message sent to Kafka topic "${topic}"`);
    return true;
  } catch (error) {
    console.error(`Error sending message to Kafka topic "${topic}":`, error);
    return false;
  }
};

// Kafka Consumer Example (conceptual, actual consumption is more complex)
// export const consumeKafkaMessages = async (topic: string, eachMessageCallback: (payload: { topic: string, partition: number, message: any }) => Promise<void>) => {
//   if (!kafkaConsumer) {
//     console.warn('Kafka consumer is not initialized.');
//     return;
//   }
//   try {
//     await kafkaConsumer.subscribe({ topic, fromBeginning: true });
//     await kafkaConsumer.run({
//       eachMessage: eachMessageCallback,
//     });
//   } catch (error) {
//     console.error(`Error consuming messages from Kafka topic "${topic}":`, error);
//   }
// };


// RabbitMQ Publish Example
export const publishRabbitMQMessage = async (exchange: string, routingKey: string, content: Buffer | string | object) => {
  if (!rabbitMQChannel) {
    console.warn('RabbitMQ channel is not initialized. Message not published.');
    // Optionally try to connect here if lazy loading
    // await connectRabbitMQ();
    // if (!rabbitMQChannel) return false;
    return false;
  }
  try {
    const message = Buffer.isBuffer(content) ? content : Buffer.from(typeof content === 'object' ? JSON.stringify(content) : content);
    rabbitMQChannel.publish(exchange, routingKey, message, { persistent: true });
    console.info(`Message published to RabbitMQ exchange "${exchange}" with routing key "${routingKey}"`);
    return true;
  } catch (error) {
    console.error(`Error publishing message to RabbitMQ exchange "${exchange}":`, error);
    // Handle channel/connection errors and potentially try to republish
    return false;
  }
};

// RabbitMQ Consume Example (conceptual)
// export const consumeRabbitMQMessages = async (queueName: string, onMessageCallback: (msg: amqp.ConsumeMessage | null) => void) => {
//   if (!rabbitMQChannel) {
//     console.warn('RabbitMQ channel is not initialized.');
//     return;
//   }
//   try {
//     await rabbitMQChannel.consume(queueName, (msg) => {
//       onMessageCallback(msg);
//       if (msg) {
//         // rabbitMQChannel.ack(msg); // Acknowledge message after processing
//       }
//     });
//     console.info(`Consuming messages from RabbitMQ queue "${queueName}"`);
//   } catch (error) {
//     console.error(`Error consuming messages from RabbitMQ queue "${queueName}":`, error);
//   }
// };


// Graceful shutdown (conceptual, depends on server lifecycle)
// export const disconnectMessageBrokers = async () => {
//   if (kafkaProducer) await kafkaProducer.disconnect();
//   if (kafkaConsumer) await kafkaConsumer.disconnect();
//   if (rabbitMQChannel) await rabbitMQChannel.close();
//   if (rabbitMQConnection) await rabbitMQConnection.close();
//   console.info('Disconnected from message brokers.');
// };

// Export clients if direct access is needed, though prefer service functions
export { kafkaProducer, kafkaConsumer, rabbitMQChannel, rabbitMQConnection };
